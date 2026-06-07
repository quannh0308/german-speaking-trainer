/**
 * Generate Polly audio for all v2-* content items, using the voiceId stored in each META record.
 * 
 * Usage: node scripts/generate-audio-v2.js
 * Requires: AWS credentials with Polly + S3 + DynamoDB access (us-east-1)
 */
const { PollyClient, SynthesizeSpeechCommand } = require('@aws-sdk/client-polly');
const { S3Client, PutObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, ScanCommand, QueryCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');

const REGION = 'us-east-1';
const TABLE = 'GermanTrainer-Storage-Content';
const BUCKET = 'germantrainer-v2-media-540280373855';

const polly = new PollyClient({ region: REGION });
const s3 = new S3Client({ region: REGION });
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }));

async function synthesize(text, voiceId) {
  const resp = await polly.send(new SynthesizeSpeechCommand({
    Engine: 'neural', VoiceId: voiceId, LanguageCode: 'de-DE',
    OutputFormat: 'mp3', Text: text,
  }));
  return Buffer.from(await resp.AudioStream.transformToByteArray());
}

async function getSpeechMarks(text, voiceId) {
  const resp = await polly.send(new SynthesizeSpeechCommand({
    Engine: 'neural', VoiceId: voiceId, LanguageCode: 'de-DE',
    OutputFormat: 'json', SpeechMarkTypes: ['word'], Text: text,
  }));
  const raw = Buffer.from(await resp.AudioStream.transformToByteArray()).toString('utf-8');
  return raw.trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
}

async function s3Exists(key) {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    return true;
  } catch { return false; }
}

async function main() {
  // Scan for all v2-* META records
  let items = [], lastKey;
  do {
    const resp = await ddb.send(new ScanCommand({
      TableName: TABLE,
      FilterExpression: 'sk = :sk AND begins_with(pk, :prefix)',
      ExpressionAttributeValues: { ':sk': 'META', ':prefix': 'CONTENT#v2-' },
      ExclusiveStartKey: lastKey,
    }));
    items.push(...(resp.Items || []));
    lastKey = resp.LastEvaluatedKey;
  } while (lastKey);

  console.log(`Found ${items.length} v2 content items`);

  let generated = 0, skipped = 0, errors = 0;

  for (const meta of items) {
    const contentId = meta.id;
    const voiceId = meta.voiceId || 'Vicki';

    const segResp = await ddb.send(new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: 'pk = :pk AND begins_with(sk, :seg)',
      ExpressionAttributeValues: { ':pk': `CONTENT#${contentId}`, ':seg': 'SEG#' },
    }));
    const segments = (segResp.Items || []).sort((a, b) =>
      parseInt(a.sk.replace('SEG#', '')) - parseInt(b.sk.replace('SEG#', ''))
    );

    const firstKey = `content/${contentId}/seg-0.mp3`;
    if (await s3Exists(firstKey)) {
      skipped++;
      continue;
    }

    console.log(`[${generated + skipped + errors + 1}/${items.length}] ${contentId} (voice: ${voiceId}, ${segments.length} segs)...`);

    try {
      let cumulativeMs = 0;
      for (let i = 0; i < segments.length; i++) {
        const text = segments[i].germanText;
        if (!text) continue;

        const audio = await synthesize(text, voiceId);
        const key = `content/${contentId}/seg-${i}.mp3`;
        await s3.send(new PutObjectCommand({
          Bucket: BUCKET, Key: key, Body: audio, ContentType: 'audio/mpeg',
        }));

        const marks = await getSpeechMarks(text, voiceId);
        const words = marks.map((m, mi) => ({
          german: m.value, english: '',
          startTime: m.time,
          endTime: marks[mi + 1]?.time ?? m.time + m.value.length * 80,
        }));
        const segDuration = words.length > 0 ? words[words.length - 1].endTime : 2000;

        await ddb.send(new UpdateCommand({
          TableName: TABLE,
          Key: { pk: `CONTENT#${contentId}`, sk: `SEG#${i}` },
          UpdateExpression: 'SET words = :w, startTime = :st, endTime = :et',
          ExpressionAttributeValues: {
            ':w': words,
            ':st': cumulativeMs,
            ':et': cumulativeMs + segDuration,
          },
        }));
        cumulativeMs += segDuration + 200;
        await new Promise(r => setTimeout(r, 300));
      }
      generated++;
      console.log(`  ✓ ${contentId}: ${segments.length} segments (${voiceId})`);
    } catch (err) {
      errors++;
      console.error(`  ✗ ${contentId}: ${err.message}`);
      await new Promise(r => setTimeout(r, 2000));
    }
  }

  console.log(`\n=== Done! Generated: ${generated}, Skipped: ${skipped}, Errors: ${errors} ===`);
}

main().catch(console.error);
