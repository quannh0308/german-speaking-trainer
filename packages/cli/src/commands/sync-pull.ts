import { Command } from "commander";
import { ScanCommand } from "@aws-sdk/lib-dynamodb";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import {
  ListObjectsV2Command,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import type { S3Client as S3ClientType } from "@aws-sdk/client-s3";
import {
  createDocumentClient,
  createS3Client,
  getAllTableNames,
  getAllBucketNames,
} from "../utils/aws-clients.js";
import {
  getDataDir,
  getContentDir,
  getScoresDir,
  getExercisesDir,
  getTranslationsDir,
  getMediaDir,
  getRecordingsDir,
  getTtsCacheDir,
  writeJsonFile,
  ensureDir,
  fileExists,
} from "../utils/local-store.js";
import { matchesETag } from "../utils/hash.js";
import {
  CUMULATIVE_SUMMARY_SK,
  SCORE_SK_PREFIX,
  WEEKLY_SUMMARY_SK_PREFIX,
  contentIdFromPk,
  exerciseIdFromPk,
} from "@german-trainer/shared";
import { join, dirname } from "node:path";
import { writeFile } from "node:fs/promises";
import type { Readable } from "node:stream";

// --- Types ---

export interface SyncPullOptions {
  region?: string;
  profile?: string;
  tablePrefix?: string;
  bucketPrefix?: string;
  incremental: boolean;
  force: boolean;
}

export interface PullResult {
  dynamodb: { tablesScanned: number; recordsWritten: number };
  s3: { bucketsScanned: number; objectsDownloaded: number; objectsSkipped: number };
}

// --- DynamoDB Pull ---

/**
 * Scans a DynamoDB table with pagination, returning all records.
 */
async function scanAllRecords(
  docClient: DynamoDBDocumentClient,
  tableName: string
): Promise<Record<string, unknown>[]> {
  const records: Record<string, unknown>[] = [];
  let lastEvaluatedKey: Record<string, unknown> | undefined;

  do {
    const command = new ScanCommand({
      TableName: tableName,
      ExclusiveStartKey: lastEvaluatedKey,
    });

    const response = await docClient.send(command);

    if (response.Items) {
      records.push(...(response.Items as Record<string, unknown>[]));
    }

    lastEvaluatedKey = response.LastEvaluatedKey as
      | Record<string, unknown>
      | undefined;
  } while (lastEvaluatedKey);

  return records;
}

/**
 * Processes Content table records: groups by PK and writes one JSON file per content ID.
 * PK = "CONTENT#{id}", SK = "META" or "SEG#{segmentIndex}"
 */
async function writeContentRecords(
  records: Record<string, unknown>[]
): Promise<number> {
  const contentDir = await getContentDir();
  await ensureDir(contentDir);

  // Group records by PK (content ID)
  const grouped = new Map<string, Record<string, unknown>[]>();
  for (const record of records) {
    const pk = record.PK as string;
    if (!grouped.has(pk)) {
      grouped.set(pk, []);
    }
    grouped.get(pk)!.push(record);
  }

  let filesWritten = 0;
  for (const [pk, items] of grouped) {
    const id = contentIdFromPk(pk);
    const filePath = join(contentDir, `${id}.json`);
    await writeJsonFile(filePath, items);
    filesWritten++;
  }

  return filesWritten;
}

/**
 * Processes Scores table records: writes session scores and summaries to separate files.
 * PK = "USER#{userId}", SK = "SCORE#CONTENT#{contentId}#SESSION#{sessionId}" or "SUMMARY#..."
 */
async function writeScoreRecords(
  records: Record<string, unknown>[]
): Promise<number> {
  const scoresDir = await getScoresDir();
  const sessionsDir = join(scoresDir, "sessions");
  const weeklyDir = join(scoresDir, "weekly");
  await ensureDir(sessionsDir);
  await ensureDir(weeklyDir);

  let filesWritten = 0;

  for (const record of records) {
    const sk = record.SK as string;

    if (sk.startsWith(SCORE_SK_PREFIX)) {
      // Session score: SK = "SCORE#CONTENT#{contentId}#SESSION#{sessionId}"
      const sessionMatch = sk.match(/SESSION#(.+)$/);
      const sessionId = sessionMatch ? sessionMatch[1] : sanitizeKey(sk);
      const filePath = join(sessionsDir, `${sessionId}.json`);
      await writeJsonFile(filePath, record);
      filesWritten++;
    } else if (sk.startsWith(WEEKLY_SUMMARY_SK_PREFIX)) {
      // Weekly summary: SK = "SUMMARY#WEEKLY#{yearWeek}"
      const yearWeek = sk.replace(WEEKLY_SUMMARY_SK_PREFIX, "");
      const filePath = join(weeklyDir, `${yearWeek}.json`);
      await writeJsonFile(filePath, record);
      filesWritten++;
    } else if (sk.startsWith(CUMULATIVE_SUMMARY_SK)) {
      // Cumulative summary
      const filePath = join(scoresDir, "cumulative.json");
      await writeJsonFile(filePath, record);
      filesWritten++;
    } else {
      // Fallback: write with sanitized key
      const filePath = join(scoresDir, `${sanitizeKey(sk)}.json`);
      await writeJsonFile(filePath, record);
      filesWritten++;
    }
  }

  return filesWritten;
}

/**
 * Processes Exercises table records: writes each exercise as a separate JSON file.
 */
async function writeExerciseRecords(
  records: Record<string, unknown>[]
): Promise<number> {
  const exercisesDir = await getExercisesDir();
  await ensureDir(exercisesDir);

  let filesWritten = 0;

  for (const record of records) {
    // Use PK or a unique identifier from the record
    const pk = (record.PK as string) ?? (record.SK as string) ?? `exercise-${filesWritten}`;
    const id = exerciseIdFromPk(pk).replace(/^EXERCISES#/, "");
    const filePath = join(exercisesDir, `${sanitizeKey(id)}.json`);
    await writeJsonFile(filePath, record);
    filesWritten++;
  }

  return filesWritten;
}

/**
 * Processes Translations table records: aggregates all into a single cache.json file.
 */
async function writeTranslationRecords(
  records: Record<string, unknown>[]
): Promise<number> {
  const translationsDir = await getTranslationsDir();
  await ensureDir(translationsDir);

  if (records.length === 0) return 0;

  const filePath = join(translationsDir, "cache.json");
  await writeJsonFile(filePath, records);
  return 1;
}

/**
 * Sanitizes a DynamoDB key value for use as a filename.
 * Replaces characters that are invalid in filenames.
 */
function sanitizeKey(key: string): string {
  return key.replace(/[#:/\\?*"<>|]/g, "_");
}

/**
 * Pulls all records from DynamoDB tables and writes them as local JSON files.
 * Accepts an optional onProgress callback that reports (current, total) counts.
 */
export async function pullDynamoDBRecords(
  _options: SyncPullOptions,
  onProgress?: (current: number, total: number) => void
): Promise<{ tablesScanned: number; recordsWritten: number }> {
  const docClient = createDocumentClient();
  const tableNames = getAllTableNames();

  let totalRecordsWritten = 0;
  let tablesScanned = 0;

  // Scan all tables first to know the total record count
  const contentRecords = await scanAllRecords(docClient, tableNames.content);
  const scoreRecords = await scanAllRecords(docClient, tableNames.scores);
  const exerciseRecords = await scanAllRecords(docClient, tableNames.exercises);
  const translationRecords = await scanAllRecords(docClient, tableNames.translations);

  const totalRecords =
    contentRecords.length + scoreRecords.length + exerciseRecords.length + translationRecords.length;

  // Content table
  const contentWritten = await writeContentRecords(contentRecords);
  totalRecordsWritten += contentWritten;
  tablesScanned++;
  onProgress?.(totalRecordsWritten, totalRecords);

  // Scores table
  const scoresWritten = await writeScoreRecords(scoreRecords);
  totalRecordsWritten += scoresWritten;
  tablesScanned++;
  onProgress?.(totalRecordsWritten, totalRecords);

  // Exercises table
  const exercisesWritten = await writeExerciseRecords(exerciseRecords);
  totalRecordsWritten += exercisesWritten;
  tablesScanned++;
  onProgress?.(totalRecordsWritten, totalRecords);

  // Translations table
  const translationsWritten = await writeTranslationRecords(translationRecords);
  totalRecordsWritten += translationsWritten;
  tablesScanned++;
  onProgress?.(totalRecordsWritten, totalRecords);

  return { tablesScanned, recordsWritten: totalRecordsWritten };
}

// --- S3 Pull ---

/**
 * Collects the body of an S3 GetObject response into a Buffer.
 */
async function streamToBuffer(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

/**
 * Lists all objects in an S3 bucket using paginated ListObjectsV2.
 * Returns each object's key and ETag for incremental comparison.
 */
async function listAllObjects(
  s3Client: S3ClientType,
  bucketName: string
): Promise<Array<{ key: string; etag: string }>> {
  const objects: Array<{ key: string; etag: string }> = [];
  let continuationToken: string | undefined;

  do {
    const command = new ListObjectsV2Command({
      Bucket: bucketName,
      ContinuationToken: continuationToken,
    });

    const response = await s3Client.send(command);

    if (response.Contents) {
      for (const obj of response.Contents) {
        if (obj.Key) {
          objects.push({ key: obj.Key, etag: obj.ETag ?? "" });
        }
      }
    }

    continuationToken = response.IsTruncated
      ? response.NextContinuationToken
      : undefined;
  } while (continuationToken);

  return objects;
}

/**
 * Downloads a single S3 object and writes it to the local filesystem.
 */
async function downloadObject(
  s3Client: S3ClientType,
  bucketName: string,
  key: string,
  localPath: string
): Promise<void> {
  const command = new GetObjectCommand({
    Bucket: bucketName,
    Key: key,
  });

  const response = await s3Client.send(command);

  if (!response.Body) {
    return;
  }

  await ensureDir(dirname(localPath));
  const buffer = await streamToBuffer(response.Body as Readable);
  await writeFile(localPath, buffer);
}

/**
 * Downloads all S3 objects to matching local paths.
 * When incremental is true, skips files whose local hash matches the S3 ETag.
 * Accepts an optional onProgress callback that reports (current, total) counts.
 */
export async function pullS3Objects(
  options: SyncPullOptions,
  onProgress?: (current: number, total: number) => void
): Promise<{ bucketsScanned: number; objectsDownloaded: number; objectsSkipped: number }> {
  const s3Client = createS3Client();
  const bucketNames = getAllBucketNames();

  // Map each bucket key to its local directory
  const bucketToLocalDir: Array<{ bucket: string; getDir: () => Promise<string> }> = [
    { bucket: bucketNames.media, getDir: getMediaDir },
    { bucket: bucketNames.recordings, getDir: getRecordingsDir },
    { bucket: bucketNames.ttsCache, getDir: getTtsCacheDir },
  ];

  // First pass: list all objects across all buckets to get total count
  const bucketObjects: Array<{
    bucket: string;
    localDir: string;
    objects: Array<{ key: string; etag: string }>;
  }> = [];

  let bucketsScanned = 0;

  for (const { bucket, getDir } of bucketToLocalDir) {
    const localDir = await getDir();
    await ensureDir(localDir);

    const objects = await listAllObjects(s3Client, bucket);
    bucketsScanned++;
    bucketObjects.push({ bucket, localDir, objects });
  }

  const totalObjects = bucketObjects.reduce((sum, b) => sum + b.objects.length, 0);
  let objectsProcessed = 0;
  let objectsDownloaded = 0;
  let objectsSkipped = 0;

  // Second pass: download/skip each object with progress reporting
  for (const { bucket, localDir, objects } of bucketObjects) {
    for (const { key, etag } of objects) {
      const localPath = join(localDir, key);

      // Incremental mode: skip unchanged files unless force is set
      if (options.incremental && !options.force) {
        const localExists = await fileExists(localPath);
        if (localExists && etag) {
          const matches = await matchesETag(localPath, etag);
          if (matches) {
            objectsSkipped++;
            objectsProcessed++;
            onProgress?.(objectsProcessed, totalObjects);
            continue;
          }
        }
      }

      await downloadObject(s3Client, bucket, key, localPath);
      objectsDownloaded++;
      objectsProcessed++;
      onProgress?.(objectsProcessed, totalObjects);
    }
  }

  return { bucketsScanned, objectsDownloaded, objectsSkipped };
}

// --- Main Orchestrator ---

/**
 * Executes the full sync-pull operation:
 * 1. Pull DynamoDB records → write as local JSON
 * 2. Pull S3 objects → download to local paths
 *
 * Can be called programmatically or via CLI.
 */
export async function syncPull(options: SyncPullOptions): Promise<PullResult> {
  // Apply environment overrides from CLI options
  if (options.region) {
    process.env.AWS_REGION = options.region;
  }
  if (options.profile) {
    process.env.AWS_PROFILE = options.profile;
  }
  if (options.tablePrefix) {
    process.env.DYNAMODB_TABLE_PREFIX = options.tablePrefix;
  }
  if (options.bucketPrefix) {
    process.env.S3_BUCKET_PREFIX = options.bucketPrefix;
  }

  const ora = (await import("ora")).default;
  const chalk = (await import("chalk")).default;

  console.log(chalk.bold("\n📥 Sync Pull — Downloading from AWS to local store\n"));

  // --- Step 1: Pull DynamoDB records ---
  const dynamoSpinner = ora("Pulling DynamoDB records...").start();
  let dynamoResult: { tablesScanned: number; recordsWritten: number };

  try {
    dynamoResult = await pullDynamoDBRecords(options, (current, total) => {
      dynamoSpinner.text = `Pulling DynamoDB records... (${current}/${total})`;
    });
    dynamoSpinner.succeed(
      `DynamoDB: ${dynamoResult.recordsWritten} records from ${dynamoResult.tablesScanned} tables`
    );
  } catch (error) {
    dynamoSpinner.fail("DynamoDB pull failed");
    throw error;
  }

  // --- Step 2: Pull S3 objects ---
  const s3Spinner = ora("Downloading S3 objects...").start();
  let s3Result: { bucketsScanned: number; objectsDownloaded: number; objectsSkipped: number };

  try {
    s3Result = await pullS3Objects(options, (current, total) => {
      s3Spinner.text = `Downloading S3 objects... (${current}/${total})`;
    });
    const skippedMsg = s3Result.objectsSkipped > 0
      ? ` (${s3Result.objectsSkipped} unchanged, skipped)`
      : "";
    s3Spinner.succeed(
      `S3: ${s3Result.objectsDownloaded} objects from ${s3Result.bucketsScanned} buckets${skippedMsg}`
    );
  } catch (error) {
    s3Spinner.fail("S3 download failed");
    throw error;
  }

  // --- Summary ---
  console.log(chalk.green("\n✅ Sync pull complete!\n"));

  return {
    dynamodb: dynamoResult,
    s3: s3Result,
  };
}

// --- CLI Command Definition ---

const program = new Command();

program
  .name("sync-pull")
  .description("Pull all data from AWS (DynamoDB + S3) to the local data store")
  .option("--region <region>", "AWS region (overrides AWS_REGION env var)")
  .option("--profile <profile>", "AWS credentials profile (overrides AWS_PROFILE env var)")
  .option("--table-prefix <prefix>", "DynamoDB table name prefix (overrides DYNAMODB_TABLE_PREFIX)")
  .option("--bucket-prefix <prefix>", "S3 bucket name prefix (overrides S3_BUCKET_PREFIX)")
  .option("--incremental", "Skip unchanged files (default: true)", true)
  .option("--force", "Re-download everything regardless of hash match", false)
  .action(async (opts) => {
    const options: SyncPullOptions = {
      region: opts.region,
      profile: opts.profile,
      tablePrefix: opts.tablePrefix,
      bucketPrefix: opts.bucketPrefix,
      incremental: opts.force ? false : opts.incremental,
      force: opts.force ?? false,
    };

    try {
      await syncPull(options);
    } catch (error) {
      const chalk = (await import("chalk")).default;
      console.error(chalk.red(`\n❌ Sync pull failed: ${(error as Error).message}\n`));
      process.exit(1);
    }
  });

// --- Run as script ---

const isDirectExecution =
  process.argv[1] &&
  (process.argv[1].endsWith("sync-pull.ts") ||
    process.argv[1].endsWith("sync-pull.js"));

if (isDirectExecution) {
  program.parse(process.argv);
}

export { program as syncPullCommand };
