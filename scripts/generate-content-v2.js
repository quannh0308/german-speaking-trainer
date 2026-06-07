/**
 * Generate 100 content items with varied voices and tones.
 * 10 topics x 10 items each, rotating Polly neural voices.
 * 
 * Usage: node scripts/generate-content-v2.js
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

const VOICES = ['Daniel', 'Vicki', 'Hannah'];
const TONES = ['funny', 'serious', 'political', 'news', 'romantic', 'dramatic', 'casual', 'motivational', 'sarcastic', 'philosophical'];

const TOPICS = ['daily', 'travel', 'food', 'sports', 'culture', 'technology', 'political', 'science', 'humor', 'philosophy'];
const TOPIC_DESCRIPTIONS = {
  daily: 'everyday life: greetings, family, shopping, weather, hobbies',
  travel: 'traveling: airports, trains, hotels, directions, sightseeing',
  food: 'food and cooking: restaurants, grocery shopping, recipes, café',
  sports: 'sports: football, hiking, cycling, gym, swimming',
  culture: 'German culture: festivals, music, traditions, Karneval',
  technology: 'technology: smartphones, apps, internet, computers',
  political: 'politics: elections, government, EU, economy basics',
  science: 'simple science: weather, animals, nature, environment',
  humor: 'funny situations: jokes, misunderstandings, wordplay, slapstick',
  philosophy: 'simple philosophy: life questions, happiness, time, friendship',
};

async function generateContent(topic, tone, batchIndex) {
  const desc = TOPIC_DESCRIPTIONS[topic];
  const prompt = `Generate a German speaking practice passage for BEGINNERS (A1/A2 level) about ${desc}.
The tone must be: ${tone.toUpperCase()}. Write as if the speaker has a ${tone} personality.
Batch ${batchIndex} - make this unique.

Return ONLY valid JSON:
{"title":"Short German title (2-4 words)","segments":[{"germanText":"Simple German sentence.","englishTranslation":"English translation.","words":["each","word","from","germanText"]}]}

Requirements:
- Exactly 3-4 segments
- Each segment: ONE sentence, 4-8 words max
- Use present tense (Präsens) primarily
- Basic A1/A2 vocabulary only
- The ${tone} tone should come through in word choice and sentence style
- Words array must exactly match germanText split by spaces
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

async function storeContent(data, topic, tone, voiceId) {
  const id = `v2-${topic}-${randomUUID().slice(0, 8)}`;
  const maxScore = data.segments.reduce((sum, s) => sum + s.germanText.split(/\s+/).length * 10, 0);

  const contentItem = {
    pk: `CONTENT#${id}`, sk: 'META',
    id, title: data.title, topic, difficulty: 'beginner',
    tone, voiceId,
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

  const localDir = path.join(__dirname, '..', 'data', 'content');
  fs.mkdirSync(localDir, { recursive: true });
  fs.writeFileSync(
    path.join(localDir, `${id}.json`),
    JSON.stringify({ contentItem, segments }, null, 2)
  );

  return id;
}

async function main() {
  let total = 0, errors = 0, voiceIdx = 0;

  for (const topic of TOPICS) {
    console.log(`\n--- Topic: ${topic} (10 items) ---`);
    for (let i = 0; i < 10; i++) {
      const tone = TONES[i]; // Each item in a topic gets a different tone
      const voiceId = VOICES[voiceIdx % VOICES.length];
      voiceIdx++;

      try {
        const data = await generateContent(topic, tone, i + 1);
        const id = await storeContent(data, topic, tone, voiceId);
        total++;
        console.log(`  [${total}/100] ✓ ${id}: "${data.title}" (${tone}, ${voiceId})`);
        await new Promise(r => setTimeout(r, 1200));
      } catch (err) {
        errors++;
        console.error(`  [ERROR] ${topic} #${i + 1} (${tone}): ${err.message}`);
        await new Promise(r => setTimeout(r, 2000));
      }
    }
  }

  console.log(`\n=== Done! Generated ${total}/100 items (${errors} errors) ===`);
}

main().catch(console.error);
