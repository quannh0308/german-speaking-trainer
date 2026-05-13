import { Command } from "commander";
import { BatchWriteCommand } from "@aws-sdk/lib-dynamodb";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import type { S3Client as S3ClientType } from "@aws-sdk/client-s3";
import {
  createDocumentClient,
  createS3Client,
  getAllTableNames,
  getAllBucketNames,
} from "../utils/aws-clients.js";
import {
  getContentDir,
  getScoresDir,
  getExercisesDir,
  getTranslationsDir,
  getMediaDir,
  getRecordingsDir,
  getTtsCacheDir,
  listJsonFiles,
  listBinaryFiles,
  readJsonFile,
  ensureDir,
} from "../utils/local-store.js";
import { computeMD5 } from "../utils/hash.js";
import { join, relative } from "node:path";
import { readFile } from "node:fs/promises";

// --- Types ---

export interface SyncPushOptions {
  region?: string;
  profile?: string;
  tablePrefix?: string;
  bucketPrefix?: string;
  incremental: boolean;
  force: boolean;
}

export interface PushResult {
  dynamodb: { tablesWritten: number; recordsWritten: number };
  s3: { bucketsWritten: number; objectsUploaded: number; objectsSkipped: number };
}

// --- DynamoDB Push ---

/**
 * Batch-writes records to a DynamoDB table in groups of 25 (max per BatchWrite).
 * Retries unprocessed items with exponential backoff.
 */
async function batchWriteRecords(
  docClient: DynamoDBDocumentClient,
  tableName: string,
  records: Record<string, unknown>[],
  onProgress?: (written: number) => void
): Promise<number> {
  let totalWritten = 0;
  const batchSize = 25;

  for (let i = 0; i < records.length; i += batchSize) {
    const batch = records.slice(i, i + batchSize);
    const putRequests = batch.map((item) => ({
      PutRequest: { Item: item },
    }));

    let unprocessed: typeof putRequests | undefined = putRequests;
    let retryCount = 0;
    const maxRetries = 5;

    while (unprocessed && unprocessed.length > 0 && retryCount < maxRetries) {
      const command = new BatchWriteCommand({
        RequestItems: {
          [tableName]: unprocessed,
        },
      });

      const response = await docClient.send(command);

      const unprocessedItems = response.UnprocessedItems?.[tableName];
      if (unprocessedItems && unprocessedItems.length > 0) {
        unprocessed = unprocessedItems as typeof putRequests;
        retryCount++;
        // Exponential backoff
        await new Promise((resolve) =>
          setTimeout(resolve, Math.pow(2, retryCount) * 100)
        );
      } else {
        unprocessed = undefined;
      }
    }

    totalWritten += batch.length;
    onProgress?.(totalWritten);
  }

  return totalWritten;
}

/**
 * Reads content JSON files from data/content/ and pushes records to the Content table.
 * Each JSON file contains an array of records (grouped by PK).
 */
async function readContentRecords(): Promise<Record<string, unknown>[]> {
  const contentDir = await getContentDir();
  await ensureDir(contentDir);
  const jsonFiles = await listJsonFiles(contentDir);
  const records: Record<string, unknown>[] = [];

  for (const filePath of jsonFiles) {
    const data = await readJsonFile<unknown>(filePath);
    if (Array.isArray(data)) {
      records.push(...(data as Record<string, unknown>[]));
    } else if (data && typeof data === "object") {
      records.push(data as Record<string, unknown>);
    }
  }

  return records;
}

/**
 * Reads score JSON files from data/scores/ (sessions, weekly, cumulative).
 */
async function readScoreRecords(): Promise<Record<string, unknown>[]> {
  const scoresDir = await getScoresDir();
  await ensureDir(scoresDir);
  const records: Record<string, unknown>[] = [];

  // Sessions
  const sessionsDir = join(scoresDir, "sessions");
  await ensureDir(sessionsDir);
  const sessionFiles = await listJsonFiles(sessionsDir);
  for (const filePath of sessionFiles) {
    const data = await readJsonFile<unknown>(filePath);
    if (data && typeof data === "object") {
      records.push(data as Record<string, unknown>);
    }
  }

  // Weekly
  const weeklyDir = join(scoresDir, "weekly");
  await ensureDir(weeklyDir);
  const weeklyFiles = await listJsonFiles(weeklyDir);
  for (const filePath of weeklyFiles) {
    const data = await readJsonFile<unknown>(filePath);
    if (data && typeof data === "object") {
      records.push(data as Record<string, unknown>);
    }
  }

  // Cumulative
  const cumulativePath = join(scoresDir, "cumulative.json");
  try {
    const data = await readJsonFile<unknown>(cumulativePath);
    if (data && typeof data === "object") {
      records.push(data as Record<string, unknown>);
    }
  } catch {
    // cumulative.json may not exist yet
  }

  return records;
}

/**
 * Reads exercise JSON files from data/exercises/.
 */
async function readExerciseRecords(): Promise<Record<string, unknown>[]> {
  const exercisesDir = await getExercisesDir();
  await ensureDir(exercisesDir);
  const jsonFiles = await listJsonFiles(exercisesDir);
  const records: Record<string, unknown>[] = [];

  for (const filePath of jsonFiles) {
    const data = await readJsonFile<unknown>(filePath);
    if (data && typeof data === "object" && !Array.isArray(data)) {
      records.push(data as Record<string, unknown>);
    } else if (Array.isArray(data)) {
      records.push(...(data as Record<string, unknown>[]));
    }
  }

  return records;
}

/**
 * Reads translation records from data/translations/cache.json.
 */
async function readTranslationRecords(): Promise<Record<string, unknown>[]> {
  const translationsDir = await getTranslationsDir();
  await ensureDir(translationsDir);
  const cachePath = join(translationsDir, "cache.json");

  try {
    const data = await readJsonFile<unknown>(cachePath);
    if (Array.isArray(data)) {
      return data as Record<string, unknown>[];
    } else if (data && typeof data === "object") {
      return [data as Record<string, unknown>];
    }
  } catch {
    // cache.json may not exist yet
  }

  return [];
}

/**
 * Pushes all local JSON records to DynamoDB tables via batch writes.
 * Accepts an optional onProgress callback that reports (current, total) counts.
 */
export async function pushDynamoDBRecords(
  _options: SyncPushOptions,
  onProgress?: (current: number, total: number) => void
): Promise<{ tablesWritten: number; recordsWritten: number }> {
  const docClient = createDocumentClient();
  const tableNames = getAllTableNames();

  // Read all records from local store
  const contentRecords = await readContentRecords();
  const scoreRecords = await readScoreRecords();
  const exerciseRecords = await readExerciseRecords();
  const translationRecords = await readTranslationRecords();

  const totalRecords =
    contentRecords.length +
    scoreRecords.length +
    exerciseRecords.length +
    translationRecords.length;

  let totalWritten = 0;
  let tablesWritten = 0;

  // Content table
  if (contentRecords.length > 0) {
    await batchWriteRecords(
      docClient,
      tableNames.content,
      contentRecords,
      (written) => {
        onProgress?.(totalWritten + written, totalRecords);
      }
    );
    totalWritten += contentRecords.length;
    tablesWritten++;
  }
  onProgress?.(totalWritten, totalRecords);

  // Scores table
  if (scoreRecords.length > 0) {
    await batchWriteRecords(
      docClient,
      tableNames.scores,
      scoreRecords,
      (written) => {
        onProgress?.(totalWritten + written, totalRecords);
      }
    );
    totalWritten += scoreRecords.length;
    tablesWritten++;
  }
  onProgress?.(totalWritten, totalRecords);

  // Exercises table
  if (exerciseRecords.length > 0) {
    await batchWriteRecords(
      docClient,
      tableNames.exercises,
      exerciseRecords,
      (written) => {
        onProgress?.(totalWritten + written, totalRecords);
      }
    );
    totalWritten += exerciseRecords.length;
    tablesWritten++;
  }
  onProgress?.(totalWritten, totalRecords);

  // Translations table
  if (translationRecords.length > 0) {
    await batchWriteRecords(
      docClient,
      tableNames.translations,
      translationRecords,
      (written) => {
        onProgress?.(totalWritten + written, totalRecords);
      }
    );
    totalWritten += translationRecords.length;
    tablesWritten++;
  }
  onProgress?.(totalWritten, totalRecords);

  return { tablesWritten, recordsWritten: totalWritten };
}

// --- S3 Push ---

/**
 * Checks if a local file matches the remote S3 object by comparing
 * the local MD5 hash with the S3 ETag. Returns true if they match.
 */
async function remoteMatchesLocal(
  s3Client: S3ClientType,
  bucketName: string,
  key: string,
  localFilePath: string
): Promise<boolean> {
  try {
    const command = new HeadObjectCommand({
      Bucket: bucketName,
      Key: key,
    });
    const response = await s3Client.send(command);
    const etag = response.ETag ?? "";

    // Strip surrounding quotes from ETag
    const stripped = etag.replace(/^"/, "").replace(/"$/, "");

    // Multipart upload ETags contain a dash — cannot compare
    if (stripped.includes("-")) {
      return false;
    }

    const localHash = await computeMD5(localFilePath);
    return localHash === stripped;
  } catch {
    // Object doesn't exist in S3 — needs upload
    return false;
  }
}

/**
 * Uploads a single file to S3.
 */
async function uploadObject(
  s3Client: S3ClientType,
  bucketName: string,
  key: string,
  localFilePath: string
): Promise<void> {
  const body = await readFile(localFilePath);
  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: key,
    Body: body,
  });
  await s3Client.send(command);
}

/**
 * Uploads all local binary files to their corresponding S3 buckets.
 * When incremental is true, skips files whose local hash matches the S3 ETag.
 * Accepts an optional onProgress callback that reports (current, total) counts.
 */
export async function pushS3Objects(
  options: SyncPushOptions,
  onProgress?: (current: number, total: number) => void
): Promise<{ bucketsWritten: number; objectsUploaded: number; objectsSkipped: number }> {
  const s3Client = createS3Client();
  const bucketNames = getAllBucketNames();

  // Map each local directory to its corresponding S3 bucket
  const dirToBucket: Array<{ getDir: () => Promise<string>; bucket: string }> = [
    { getDir: getMediaDir, bucket: bucketNames.media },
    { getDir: getRecordingsDir, bucket: bucketNames.recordings },
    { getDir: getTtsCacheDir, bucket: bucketNames.ttsCache },
  ];

  // First pass: collect all files across all directories
  const allFiles: Array<{
    localPath: string;
    key: string;
    bucket: string;
  }> = [];

  const bucketsWithFiles = new Set<string>();

  for (const { getDir, bucket } of dirToBucket) {
    const localDir = await getDir();
    await ensureDir(localDir);
    const files = await listBinaryFiles(localDir);

    for (const filePath of files) {
      const key = relative(localDir, filePath);
      allFiles.push({ localPath: filePath, key, bucket });
      bucketsWithFiles.add(bucket);
    }
  }

  const totalFiles = allFiles.length;
  let objectsProcessed = 0;
  let objectsUploaded = 0;
  let objectsSkipped = 0;

  // Second pass: upload/skip each file with progress reporting
  for (const { localPath, key, bucket } of allFiles) {
    // Incremental mode: skip unchanged files unless force is set
    if (options.incremental && !options.force) {
      const matches = await remoteMatchesLocal(s3Client, bucket, key, localPath);
      if (matches) {
        objectsSkipped++;
        objectsProcessed++;
        onProgress?.(objectsProcessed, totalFiles);
        continue;
      }
    }

    await uploadObject(s3Client, bucket, key, localPath);
    objectsUploaded++;
    objectsProcessed++;
    onProgress?.(objectsProcessed, totalFiles);
  }

  return {
    bucketsWritten: bucketsWithFiles.size,
    objectsUploaded,
    objectsSkipped,
  };
}

// --- Main Orchestrator ---

/**
 * Executes the full sync-push operation:
 * 1. Push local JSON records → batch-write to DynamoDB
 * 2. Push local binary files → upload to S3
 *
 * Can be called programmatically or via CLI.
 */
export async function syncPush(options: SyncPushOptions): Promise<PushResult> {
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

  console.log(chalk.bold("\n📤 Sync Push — Uploading from local store to AWS\n"));

  // --- Step 1: Push DynamoDB records ---
  const dynamoSpinner = ora("Pushing to DynamoDB...").start();
  let dynamoResult: { tablesWritten: number; recordsWritten: number };

  try {
    dynamoResult = await pushDynamoDBRecords(options, (current, total) => {
      dynamoSpinner.text = `Pushing to DynamoDB... (${current}/${total})`;
    });
    dynamoSpinner.succeed(
      `DynamoDB: ${dynamoResult.recordsWritten} records to ${dynamoResult.tablesWritten} tables`
    );
  } catch (error) {
    dynamoSpinner.fail("DynamoDB push failed");
    throw error;
  }

  // --- Step 2: Push S3 objects ---
  const s3Spinner = ora("Uploading to S3...").start();
  let s3Result: { bucketsWritten: number; objectsUploaded: number; objectsSkipped: number };

  try {
    s3Result = await pushS3Objects(options, (current, total) => {
      s3Spinner.text = `Uploading to S3... (${current}/${total})`;
    });
    const skippedMsg =
      s3Result.objectsSkipped > 0
        ? ` (${s3Result.objectsSkipped} unchanged, skipped)`
        : "";
    s3Spinner.succeed(
      `S3: ${s3Result.objectsUploaded} objects to ${s3Result.bucketsWritten} buckets${skippedMsg}`
    );
  } catch (error) {
    s3Spinner.fail("S3 upload failed");
    throw error;
  }

  // --- Summary ---
  console.log(chalk.green("\n✅ Sync push complete!\n"));

  return {
    dynamodb: dynamoResult,
    s3: s3Result,
  };
}

// --- CLI Command Definition ---

const program = new Command();

program
  .name("sync-push")
  .description("Push all local data to AWS (DynamoDB + S3)")
  .option("--region <region>", "AWS region (overrides AWS_REGION env var)")
  .option("--profile <profile>", "AWS credentials profile (overrides AWS_PROFILE env var)")
  .option("--table-prefix <prefix>", "DynamoDB table name prefix (overrides DYNAMODB_TABLE_PREFIX)")
  .option("--bucket-prefix <prefix>", "S3 bucket name prefix (overrides S3_BUCKET_PREFIX)")
  .option("--incremental", "Skip unchanged S3 files (default: true)", true)
  .option("--force", "Re-upload everything regardless of hash match", false)
  .action(async (opts) => {
    const options: SyncPushOptions = {
      region: opts.region,
      profile: opts.profile,
      tablePrefix: opts.tablePrefix,
      bucketPrefix: opts.bucketPrefix,
      incremental: opts.force ? false : opts.incremental,
      force: opts.force ?? false,
    };

    try {
      await syncPush(options);
    } catch (error) {
      const chalk = (await import("chalk")).default;
      console.error(chalk.red(`\n❌ Sync push failed: ${(error as Error).message}\n`));
      process.exit(1);
    }
  });

// --- Run as script ---

const isDirectExecution =
  process.argv[1] &&
  (process.argv[1].endsWith("sync-push.ts") ||
    process.argv[1].endsWith("sync-push.js"));

if (isDirectExecution) {
  program.parse(process.argv);
}

export { program as syncPushCommand };
