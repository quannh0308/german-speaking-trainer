/**
 * Pre-generate grammar reviews + practice drills for ALL existing lessons.
 * Stores in DynamoDB (Drills table) and syncs locally for offline persistence.
 *
 * Usage: node scripts/generate-grammar-drills.js
 * Requires: AWS credentials with Bedrock + DynamoDB access (us-east-1)
 *
 * Architecture note: This is a critical data pipeline script.
 * Grammar/drills are generated once per lesson and cached forever.
 * The sync-data-local.py script pulls this data to git for offline use.
 */
const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand, GetCommand, QueryCommand, ScanCommand } = require('@aws-sdk/lib-dynamodb');

const bedrock = new BedrockRuntimeClient({ region: 'us-east-1' });
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: 'us-east-1' }));
const CONTENT_TABLE = 'GermanTrainer-Storage-Content';
const DRILLS_TABLE = 'GermanTrainer-Storage-Drills';
const MODEL = 'us.anthropic.claude-haiku-4-5-20251001-v1:0';

async function callBedrock(prompt) {
  const result = await bedrock.send(new InvokeModelCommand({
    modelId: MODEL,
    contentType: 'application/json',
    accept: 'application/json',
    body: JSON.stringify({
      anthropic_version: 'bedrock-2023-05-31',
      max_tokens: 4096,
      messages: [{ role: 'user', content: prompt }],
    }),
  }));
  const parsed = JSON.parse(new TextDecoder().decode(result.body));
  return parsed.content?.[0]?.text || '';
}

async function getAllLessonIds() {
  const items = [];
  let lastKey;
  do {
    const result = await ddb.send(new ScanCommand({
      TableName: CONTENT_TABLE,
      FilterExpression: 'sk = :meta',
      ExpressionAttributeValues: { ':meta': 'META' },
      ProjectionExpression: 'pk, title, difficulty, topic',
      ...(lastKey && { ExclusiveStartKey: lastKey }),
    }));
    items.push(...(result.Items || []));
    lastKey = result.LastEvaluatedKey;
  } while (lastKey);
  return items.map(i => ({
    id: i.pk.replace('CONTENT#', ''),
    title: i.title,
    difficulty: i.difficulty,
    topic: i.topic,
  }));
}

async function getSegments(contentId) {
  const result = await ddb.send(new QueryCommand({
    TableName: CONTENT_TABLE,
    KeyConditionExpression: 'pk = :pk AND begins_with(sk, :seg)',
    ExpressionAttributeValues: { ':pk': `CONTENT#${contentId}`, ':seg': 'SEG#' },
    ProjectionExpression: 'germanText',
  }));
  return (result.Items || []).map(i => i.germanText).filter(Boolean);
}

async function hasGrammar(contentId) {
  const result = await ddb.send(new GetCommand({
    TableName: DRILLS_TABLE,
    Key: { pk: `LESSON#${contentId}`, sk: 'GRAMMAR' },
  }));
  return !!result.Item;
}

async function hasDrills(contentId) {
  const result = await ddb.send(new GetCommand({
    TableName: DRILLS_TABLE,
    Key: { pk: `LESSON#${contentId}`, sk: 'DRILLS' },
  }));
  return !!result.Item;
}

async function generateGrammar(contentId, sentences) {
  const prompt = `You are a German language teacher for A1 beginners. Analyze these German sentences and return ONLY valid JSON (no markdown, no code fences):

Sentences:
${sentences.map((s, i) => `${i + 1}. ${s}`).join('\n')}

Return this exact JSON structure:
{
  "sentenceAnalysis": [{"sentence": "...", "structure": "Subject + Verb + Object", "explanation": "brief English explanation"}],
  "verbConjugation": [{"verb": "used form", "infinitive": "...", "conjugation": {"ich": "...", "du": "...", "er_sie_es": "...", "wir": "...", "ihr": "...", "sie_Sie": "..."}}],
  "nounCases": [{"noun": "...", "article": "der/die/das", "nominativ": "der Mann", "akkusativ": "den Mann", "dativ": "dem Mann"}],
  "keyRule": {"title": "...", "explanation": "...", "example": "..."},
  "commonMistakes": [{"mistake": "...", "correction": "...", "tip": "..."}]
}

Keep explanations short and beginner-friendly. Use English for explanations. Include 2-3 verbs max, 2-3 nouns max.`;

  const text = await callBedrock(prompt);
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  return JSON.parse(jsonMatch?.[0] || text);
}

async function generateDrills(contentId, sentences) {
  const prompt = `You are a German A1 exercise generator. Based on these sentences a student just practiced speaking:

${sentences.map((s, i) => `${i + 1}. ${s}`).join('\n')}

Generate exactly 6 exercises as a JSON array. Return ONLY valid JSON (no markdown, no code fences). Mix these types:
- 2x "multiple_choice": question + 4 options (one correct)
- 2x "fill_blank": sentence with ___ blank + correct answer
- 1x "word_order": jumbled words array as options + correct sentence as correctAnswer
- 1x "match_pairs": pairs as options [{left,right},...] + correctAnswer = "matched"

Each exercise format:
{"type": "multiple_choice"|"fill_blank"|"word_order"|"match_pairs", "question": "...", "options": [...], "correctAnswer": "...", "hint": "...", "explanation": "..."}

Focus on grammar from the sentences: verb conjugation, articles, word order, cases. Keep it A1 level.`;

  const text = await callBedrock(prompt);
  const jsonMatch = text.match(/\[[\s\S]*\]/);
  return JSON.parse(jsonMatch?.[0] || text);
}

async function main() {
  console.log('='.repeat(60));
  console.log('Grammar + Drills Pre-Generation');
  console.log('='.repeat(60));

  const lessons = await getAllLessonIds();
  console.log(`Found ${lessons.length} lessons\n`);

  let grammarGenerated = 0, grammarSkipped = 0, grammarFailed = 0;
  let drillsGenerated = 0, drillsSkipped = 0, drillsFailed = 0;

  for (let i = 0; i < lessons.length; i++) {
    const lesson = lessons[i];
    const prefix = `[${i + 1}/${lessons.length}] ${lesson.id.substring(0, 20)}...`;

    // Check if already generated
    const hasG = await hasGrammar(lesson.id);
    const hasD = await hasDrills(lesson.id);

    if (hasG && hasD) {
      grammarSkipped++;
      drillsSkipped++;
      process.stdout.write(`${prefix} ⏭️ cached\n`);
      continue;
    }

    // Fetch segments
    const sentences = await getSegments(lesson.id);
    if (!sentences.length) {
      process.stdout.write(`${prefix} ⚠️ no segments\n`);
      grammarFailed++;
      drillsFailed++;
      continue;
    }

    // Generate grammar
    if (!hasG) {
      try {
        const grammar = await generateGrammar(lesson.id, sentences);
        await ddb.send(new PutCommand({
          TableName: DRILLS_TABLE,
          Item: { pk: `LESSON#${lesson.id}`, sk: 'GRAMMAR', data: grammar, createdAt: new Date().toISOString() },
        }));
        grammarGenerated++;
        process.stdout.write(`${prefix} 📖 grammar ✅`);
      } catch (e) {
        grammarFailed++;
        process.stdout.write(`${prefix} 📖 grammar ❌ ${e.message?.substring(0, 40)}`);
      }
    } else {
      grammarSkipped++;
      process.stdout.write(`${prefix} 📖 cached`);
    }

    // Generate drills
    if (!hasD) {
      try {
        const drills = await generateDrills(lesson.id, sentences);
        await ddb.send(new PutCommand({
          TableName: DRILLS_TABLE,
          Item: { pk: `LESSON#${lesson.id}`, sk: 'DRILLS', data: drills, createdAt: new Date().toISOString() },
        }));
        drillsGenerated++;
        process.stdout.write(` | 🏋️ drills ✅\n`);
      } catch (e) {
        drillsFailed++;
        process.stdout.write(` | 🏋️ drills ❌ ${e.message?.substring(0, 40)}\n`);
      }
    } else {
      drillsSkipped++;
      process.stdout.write(` | 🏋️ cached\n`);
    }

    // Rate limit: ~2 Bedrock calls per lesson, pace to avoid throttling
    if (!hasG || !hasD) await new Promise(r => setTimeout(r, 1000));
  }

  console.log('\n' + '='.repeat(60));
  console.log('Results:');
  console.log(`  Grammar: ${grammarGenerated} generated, ${grammarSkipped} cached, ${grammarFailed} failed`);
  console.log(`  Drills:  ${drillsGenerated} generated, ${drillsSkipped} cached, ${drillsFailed} failed`);
  console.log('='.repeat(60));
  console.log('\nRun `python3 scripts/sync-data-local.py` to pull data to git.');
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });
