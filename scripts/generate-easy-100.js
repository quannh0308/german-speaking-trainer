/**
 * Generate 100 EASY (beginner) content items across all 8 topics.
 * Stores directly to DynamoDB and also saves JSON locally for offline use.
 * 
 * Usage: node scripts/generate-easy-100.js
 * Requires: AWS credentials with Bedrock access (us-east-1)
 */
const { BedrockRuntimeClient, ConverseCommand } = require('@aws-sdk/client-bedrock-runtime');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand } = require('@aws-sdk/lib-dynamodb');
const { randomUUID } = require('crypto');
const fs = require('fs');
const path = require('path');

const bedrock = new BedrockRuntimeClient({ region: 'us-east-1' });
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: 'us-east-1' }));
const TABLE = 'GermanTrainer-Storage-Content';
const MODEL = 'us.anthropic.claude-haiku-4-5-20251001-v1:0';

// 100 items: ~12-13 per topic across 8 topics, all beginner
const CONFIGS = [
  { topic: 'daily', count: 13 },
  { topic: 'travel', count: 13 },
  { topic: 'food', count: 13 },
  { topic: 'sports', count: 13 },
  { topic: 'culture', count: 12 },
  { topic: 'technology', count: 12 },
  { topic: 'political', count: 12 },
  { topic: 'science', count: 12 },
];

const TOPIC_DESCRIPTIONS = {
  daily: 'everyday life: greetings, family, shopping, weather, hobbies, daily routines',
  travel: 'traveling: airports, trains, hotels, asking directions, sightseeing, booking tickets',
  food: 'food and cooking: ordering at restaurants, grocery shopping, recipes, bakery, café',
  sports: 'sports: football, hiking, cycling, gym, fitness, swimming, team sports',
  culture: 'German culture: festivals, music, traditions, Christmas markets, Karneval',
  technology: 'technology: smartphones, apps, internet, online shopping, computers',
  political: 'simple news: elections, government, European Union, economy basics',
  science: 'simple science: weather, animals, nature, environment, health basics',
};

async function generateContent(topic, batchIndex) {
  const desc = TOPIC_DESCRIPTIONS[topic];
  const prompt = `Generate a German speaking practice passage for ABSOLUTE BEGINNERS (A1 level) about ${desc}.
Batch ${batchIndex} - make this unique, don't repeat common phrases from other batches.

Return ONLY valid JSON:
{"title":"Short German title (2-4 words)","segments":[{"germanText":"Simple German sentence.","englishTranslation":"English translation.","words":["each","word","from","germanText"]}]}

STRICT Requirements:
- Exactly 3-4 segments
- Each segment: ONE simple sentence, 4-8 words maximum
- Use ONLY present tense (Präsens)
- Use ONLY basic vocabulary a tourist would know
- No compound nouns, no subordinate clauses
- Words array must exactly match germanText split by spaces (including punctuation attached to words)
- Return ONLY the JSON, no markdown`;

  const resp = await bedrock.send(new ConverseCommand({
    modelId: MODEL,
    messages: [{ role: 'user', content: [{ text: prompt }] }],
    inferenceConfig: { maxTokens: 1024 },
  }));

  const text = resp.output.message.content[0].text;
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('No JSON found in response');
  return JSON.parse(jsonMatch[0]);
}

async function storeContent(data, topic) {
  const id = `easy-${topic}-${randomUUID().slice(0, 8)}`;
  const maxScore = data.segments.reduce((sum, s) => sum + s.germanText.split(/\s+/).length * 10, 0);

  const contentItem = {
    pk: `CONTENT#${id}`, sk: 'META',
    id, title: data.title, topic, difficulty: 'beginner',
    mediaType: 'audio-with-image', license: 'owned',
    sourceAttribution: 'AI-generated', monetizable: true,
    totalSegments: data.segments.length, maxScore,
    createdAt: new Date().toISOString(),
  };

  await ddb.send(new PutCommand({ TableName: TABLE, Item: contentItem }));

  const segments = [];
  for (let i = 0; i < data.segments.length; i++) {
    const seg = data.segments[i];
    const words = (seg.words || seg.germanText.split(/\s+/)).map((w, wi) => ({
      german: w, english: '', startTime: wi * 500, endTime: (wi + 1) * 500,
    }));
    const segItem = {
      pk: `CONTENT#${id}`, sk: `SEG#${i}`,
      segmentIndex: i, germanText: seg.germanText,
      englishTranslation: seg.englishTranslation,
      words, startTime: i * 5000, endTime: (i + 1) * 5000,
    };
    await ddb.send(new PutCommand({ TableName: TABLE, Item: segItem }));
    segments.push(segItem);
  }

  // Save local JSON for offline use
  const localDir = path.join(__dirname, '..', 'data', 'content');
  fs.mkdirSync(localDir, { recursive: true });
  fs.writeFileSync(
    path.join(localDir, `${id}.json`),
    JSON.stringify({ contentItem, segments }, null, 2)
  );

  return id;
}

async function main() {
  let total = 0;
  let errors = 0;

  for (const { topic, count } of CONFIGS) {
    console.log(`\n--- Generating ${count} items for topic: ${topic} ---`);
    for (let i = 0; i < count; i++) {
      try {
        const data = await generateContent(topic, i + 1);
        const id = await storeContent(data, topic);
        total++;
        console.log(`  [${total}/100] ✓ ${id}: "${data.title}" (${data.segments.length} segments)`);
        // Rate limit: 1 req/sec
        await new Promise(r => setTimeout(r, 1200));
      } catch (err) {
        errors++;
        console.error(`  [ERROR] ${topic} #${i + 1}: ${err.message}`);
        await new Promise(r => setTimeout(r, 2000));
      }
    }
  }

  console.log(`\n=== Done! Generated ${total}/100 items (${errors} errors) ===`);
}

main().catch(console.error);
