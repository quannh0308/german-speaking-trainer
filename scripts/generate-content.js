const { BedrockRuntimeClient, ConverseCommand } = require('@aws-sdk/client-bedrock-runtime');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand } = require('@aws-sdk/lib-dynamodb');
const { randomUUID } = require('crypto');

const bedrock = new BedrockRuntimeClient({ region: 'us-east-1' });
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: 'us-east-1' }));
const TABLE = 'GermanTrainer-Storage-Content';
const MODEL = 'us.anthropic.claude-haiku-4-5-20251001-v1:0';

const CONFIGS = [
  { topic: 'daily', difficulty: 'beginner', count: 8 },
  { topic: 'daily', difficulty: 'intermediate', count: 8 },
  { topic: 'daily', difficulty: 'advanced', count: 5 },
  { topic: 'travel', difficulty: 'beginner', count: 5 },
  { topic: 'travel', difficulty: 'intermediate', count: 5 },
  { topic: 'travel', difficulty: 'advanced', count: 3 },
  { topic: 'food', difficulty: 'beginner', count: 5 },
  { topic: 'food', difficulty: 'intermediate', count: 5 },
  { topic: 'food', difficulty: 'advanced', count: 3 },
  { topic: 'sports', difficulty: 'beginner', count: 5 },
  { topic: 'sports', difficulty: 'intermediate', count: 5 },
  { topic: 'sports', difficulty: 'advanced', count: 3 },
  { topic: 'culture', difficulty: 'beginner', count: 5 },
  { topic: 'culture', difficulty: 'intermediate', count: 5 },
  { topic: 'culture', difficulty: 'advanced', count: 3 },
  { topic: 'technology', difficulty: 'beginner', count: 5 },
  { topic: 'technology', difficulty: 'intermediate', count: 5 },
  { topic: 'technology', difficulty: 'advanced', count: 3 },
  { topic: 'political', difficulty: 'beginner', count: 5 },
  { topic: 'political', difficulty: 'intermediate', count: 8 },
  { topic: 'political', difficulty: 'advanced', count: 5 },
  { topic: 'science', difficulty: 'beginner', count: 4 },
  { topic: 'science', difficulty: 'intermediate', count: 4 },
  { topic: 'science', difficulty: 'advanced', count: 3 },
];

async function generateContent(topic, difficulty) {
  const prompt = `Generate a German speaking practice passage about ${topic} at ${difficulty} level.
Return ONLY valid JSON with this structure:
{"title":"Short German title","segments":[{"germanText":"Full German sentence.","englishTranslation":"English translation.","words":["each","word","from","germanText"]}]}
Requirements:
- ${difficulty === 'beginner' ? '3-4' : difficulty === 'intermediate' ? '4-5' : '5-6'} segments
- Each segment: ${difficulty === 'beginner' ? '5-10' : difficulty === 'intermediate' ? '8-15' : '12-20'} words
- Topic: ${topic === 'daily' ? 'everyday life, shopping, weather, family' : topic === 'political' ? 'German politics, Bundestag, elections, EU' : topic === 'science' ? 'science, technology, environment, medicine' : topic === 'travel' ? 'airports, trains, hotels, directions, sightseeing' : topic === 'food' ? 'restaurants, recipes, grocery shopping, bakery' : topic === 'sports' ? 'football, hiking, cycling, gym, fitness' : topic === 'culture' ? 'festivals, music, traditions, history' : 'smartphones, apps, internet, computers'}
- Words array must match germanText split by spaces
- Return ONLY the JSON object, no markdown or explanation`;

  const resp = await bedrock.send(new ConverseCommand({
    modelId: MODEL,
    messages: [{ role: 'user', content: [{ text: prompt }] }],
    inferenceConfig: { maxTokens: 2048 },
  }));

  const text = resp.output.message.content[0].text;
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('No JSON found');
  return JSON.parse(jsonMatch[0]);
}

async function storeContent(data, topic, difficulty) {
  const id = `gen-${topic}-${difficulty}-${randomUUID().slice(0, 8)}`;
  const maxScore = data.segments.reduce((sum, s) => sum + s.germanText.replace(/\s/g, '').length, 0);

  // Store content item
  await ddb.send(new PutCommand({
    TableName: TABLE,
    Item: {
      pk: `CONTENT#${id}`, sk: 'META',
      id, title: data.title, topic, difficulty,
      mediaType: 'audio-with-image', license: 'owned',
      sourceAttribution: 'AI-generated', monetizable: true,
      totalSegments: data.segments.length, maxScore,
      createdAt: new Date().toISOString(),
    },
  }));

  // Store segments
  for (let i = 0; i < data.segments.length; i++) {
    const seg = data.segments[i];
    await ddb.send(new PutCommand({
      TableName: TABLE,
      Item: {
        pk: `CONTENT#${id}`, sk: `SEG#${i}`,
        segmentIndex: i, germanText: seg.germanText,
        englishTranslation: seg.englishTranslation,
        words: seg.words.map((w, wi) => ({ german: w, english: '', startTime: wi * 500, endTime: (wi + 1) * 500 })),
        startTime: i * 5000, endTime: (i + 1) * 5000,
      },
    }));
  }
  return id;
}

async function main() {
  let total = 0, success = 0, fail = 0;
  for (const cfg of CONFIGS) {
    for (let i = 0; i < cfg.count; i++) {
      total++;
      process.stdout.write(`[${total}/50] ${cfg.topic}/${cfg.difficulty}... `);
      try {
        const data = await generateContent(cfg.topic, cfg.difficulty);
        const id = await storeContent(data, cfg.topic, cfg.difficulty);
        console.log(`✅ ${data.title} (${id})`);
        success++;
      } catch (e) {
        console.log(`❌ ${e.message.substring(0, 80)}`);
        fail++;
      }
      // Rate limit
      await new Promise(r => setTimeout(r, 1000));
    }
  }
  console.log(`\n=== DONE: ${success}/50 success, ${fail} failed ===`);
}

main();
