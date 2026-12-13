/**
 * Builds grammar reviews with the same prompt and checks as the drills Lambda.
 *
 *   npx esbuild scripts/grammar-reviews.ts --bundle --platform=node --outfile=/tmp/gr.js
 *   AWS_PROFILE=<p> node /tmp/gr.js <contentId>...        # print, write nothing
 *   AWS_PROFILE=<p> node /tmp/gr.js --all --write         # every lesson without a v2 review -> Drills table
 *
 * Lesson text comes from the live Content table. Model: GRAMMAR_MODEL (default Sonnet 5.5, as in the API stack).
 */
import { BedrockRuntimeClient, InvokeModelCommand } from '@aws-sdk/client-bedrock-runtime';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { GRAMMAR_REVIEW_SK, grammarReviewPrompt, readGrammarReview } from '../packages/shared/src/index';

const REGION = 'us-east-1';
const MODEL = process.env.GRAMMAR_MODEL || 'us.anthropic.claude-sonnet-5-5';
const CONTENT_TABLE = 'GermanTrainer-Storage-Content';
const DRILLS_TABLE = 'GermanTrainer-Storage-Drills';
const CONCURRENCY = 6;

const bedrock = new BedrockRuntimeClient({ region: REGION });
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }));

async function lessonIds(): Promise<string[]> {
  const ids: string[] = [];
  let ExclusiveStartKey: Record<string, unknown> | undefined;
  do {
    const page = await ddb.send(new ScanCommand({
      TableName: CONTENT_TABLE, FilterExpression: 'sk = :meta AND begins_with(pk, :content)',
      ExpressionAttributeValues: { ':meta': 'META', ':content': 'CONTENT#' },
      ProjectionExpression: 'pk', ExclusiveStartKey,
    }));
    ids.push(...(page.Items || []).map(i => String(i.pk).replace('CONTENT#', '')));
    ExclusiveStartKey = page.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return ids.sort();
}

async function lesson(id: string) {
  const pk = `CONTENT#${id}`;
  const meta = await ddb.send(new GetCommand({ TableName: CONTENT_TABLE, Key: { pk, sk: 'META' } }));
  const segs = await ddb.send(new QueryCommand({
    TableName: CONTENT_TABLE, KeyConditionExpression: 'pk = :pk AND begins_with(sk, :s)',
    ExpressionAttributeValues: { ':pk': pk, ':s': 'SEG#' },
  }));
  const sentences = (segs.Items || []).sort((a, b) => a.segmentIndex - b.segmentIndex).map(i => i.germanText).filter(Boolean);
  return { title: meta.Item?.title as string, level: (meta.Item?.cefr as string) || 'A1', sentences };
}

async function hasReview(id: string): Promise<boolean> {
  const item = await ddb.send(new GetCommand({ TableName: DRILLS_TABLE, Key: { pk: `LESSON#${id}`, sk: GRAMMAR_REVIEW_SK } }));
  return Boolean(item.Item?.data);
}

async function build(id: string) {
  const { title, level, sentences } = await lesson(id);
  if (!sentences.length) throw new Error('no segments');
  for (let attempt = 1; attempt <= 2; attempt++) {
    const result = await bedrock.send(new InvokeModelCommand({
      modelId: MODEL, contentType: 'application/json', accept: 'application/json',
      body: JSON.stringify({ anthropic_version: 'bedrock-2023-05-31', max_tokens: 4096, messages: [{ role: 'user', content: grammarReviewPrompt(sentences, level) }] }),
    }));
    const content: any[] = JSON.parse(new TextDecoder().decode(result.body)).content || [];
    const text = content.filter(c => c.type === 'text').map(c => c.text).join('');
    try {
      const review = readGrammarReview(JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] || text), sentences);
      if (review && review.sentences.length) return { title, review };
    } catch {
      // retry once
    }
  }
  throw new Error('model returned no usable review');
}

async function main() {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const ids = args.includes('--all') ? await lessonIds() : args.filter(a => !a.startsWith('--'));
  let done = 0, skipped = 0, failed = 0, index = 0;

  async function worker() {
    while (index < ids.length) {
      const id = ids[index++];
      try {
        if (write && (await hasReview(id))) { skipped++; continue; }
        const { title, review } = await build(id);
        if (write) {
          await ddb.send(new PutCommand({
            TableName: DRILLS_TABLE,
            Item: { pk: `LESSON#${id}`, sk: GRAMMAR_REVIEW_SK, data: review, model: MODEL, createdAt: new Date().toISOString() },
          }));
          done++;
          if (done % 25 === 0) console.log(`${done} written, ${skipped} skipped, ${failed} failed of ${ids.length}`);
        } else {
          console.log(`# ${id} (${title})\n${JSON.stringify(review, null, 2)}`);
        }
      } catch (e) {
        failed++;
        console.log(`FAILED ${id}: ${(e as Error).message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: write ? CONCURRENCY : 1 }, worker));
  console.log(`done: ${done} written, ${skipped} already had one, ${failed} failed, ${ids.length} lessons`);
}

main();
