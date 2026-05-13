/**
 * SQS-triggered Lambda that mirrors writes to the sync S3 bucket
 * in local-store-compatible format.
 *
 * For DynamoDB writes: stores the record data as a JSON file under sync/ prefix.
 * For S3 writes: copies the object to the sync/ prefix maintaining key structure.
 *
 * Errors are handled per-record (logged and skipped) so a single failure
 * does not fail the entire batch.
 */

import type { SQSHandler } from "aws-lambda";
import { PutObjectCommand, CopyObjectCommand } from "@aws-sdk/client-s3";
import { s3Client } from "../utils/s3.js";
import { getEnv } from "../utils/env.js";
import type { SyncEvent } from "../services/dual-write.js";

/** Prefix used in the media bucket to store sync mirror files */
const SYNC_PREFIX = "sync/";

/**
 * Derive a sync S3 key from a DynamoDB write event.
 *
 * Maps table + key to a local-store-compatible path:
 *   - Content table → content/{key}.json
 *   - Sessions table → scores/sessions/{key}.json
 *   - Scores table → scores/{key}.json
 *   - Exercises table → exercises/{key}.json
 *   - Translations table → translations/{key}.json
 *   - Fallback → data/{table}/{key}.json
 */
function deriveDynamoDbSyncKey(table: string, key: string): string {
  const sanitizedKey = key.replace(/[^a-zA-Z0-9_\-/.#]/g, "_");

  if (table.toLowerCase().includes("content")) {
    return `${SYNC_PREFIX}content/${sanitizedKey}.json`;
  }
  if (table.toLowerCase().includes("session")) {
    return `${SYNC_PREFIX}scores/sessions/${sanitizedKey}.json`;
  }
  if (table.toLowerCase().includes("score")) {
    return `${SYNC_PREFIX}scores/${sanitizedKey}.json`;
  }
  if (table.toLowerCase().includes("exercise")) {
    return `${SYNC_PREFIX}exercises/${sanitizedKey}.json`;
  }
  if (table.toLowerCase().includes("translation")) {
    return `${SYNC_PREFIX}translations/${sanitizedKey}.json`;
  }

  return `${SYNC_PREFIX}data/${table}/${sanitizedKey}.json`;
}

/**
 * Derive a sync S3 key for an S3 copy event.
 * Maintains the original key structure under the sync/ prefix.
 */
function deriveS3SyncKey(originalKey: string): string {
  return `${SYNC_PREFIX}${originalKey}`;
}

export const handler: SQSHandler = async (event) => {
  const env = getEnv();
  const destinationBucket = env.MEDIA_BUCKET_NAME;

  for (const record of event.Records) {
    try {
      const syncEvent: SyncEvent = JSON.parse(record.body);

      if (syncEvent.type === "dynamodb-write") {
        await handleDynamoDbWrite(syncEvent, destinationBucket);
      } else if (syncEvent.type === "s3-write") {
        await handleS3Write(syncEvent, destinationBucket);
      } else {
        console.warn(
          `[sync-worker] Unknown sync event type: ${(syncEvent as SyncEvent).type}`,
        );
      }
    } catch (error) {
      console.error(
        `[sync-worker] Failed to process SQS record ${record.messageId}:`,
        error,
      );
      // Continue processing remaining records
    }
  }
};

async function handleDynamoDbWrite(
  syncEvent: SyncEvent,
  destinationBucket: string,
): Promise<void> {
  const table = syncEvent.table ?? "unknown";
  const syncKey = deriveDynamoDbSyncKey(table, syncEvent.key);

  if (syncEvent.operation === "delete") {
    // For deletes, write a tombstone marker so the local store knows to remove the file
    const tombstone = {
      _deleted: true,
      _deletedAt: syncEvent.timestamp,
      key: syncEvent.key,
      table,
    };

    await s3Client.send(
      new PutObjectCommand({
        Bucket: destinationBucket,
        Key: syncKey,
        Body: JSON.stringify(tombstone, null, 2),
        ContentType: "application/json",
      }),
    );

    console.info(`[sync-worker] Wrote delete tombstone: ${syncKey}`);
    return;
  }

  // For put/update operations, write the data as JSON
  const body = JSON.stringify(syncEvent.data ?? {}, null, 2);

  await s3Client.send(
    new PutObjectCommand({
      Bucket: destinationBucket,
      Key: syncKey,
      Body: body,
      ContentType: "application/json",
    }),
  );

  console.info(`[sync-worker] Wrote DynamoDB record to: ${syncKey}`);
}

async function handleS3Write(
  syncEvent: SyncEvent,
  destinationBucket: string,
): Promise<void> {
  const sourceBucket = syncEvent.bucket;
  if (!sourceBucket) {
    console.warn(
      `[sync-worker] S3 write event missing source bucket for key: ${syncEvent.key}`,
    );
    return;
  }

  if (syncEvent.operation === "delete") {
    // For S3 deletes, write a tombstone marker
    const syncKey = deriveS3SyncKey(syncEvent.key) + "._deleted";
    const tombstone = {
      _deleted: true,
      _deletedAt: syncEvent.timestamp,
      key: syncEvent.key,
      bucket: sourceBucket,
    };

    await s3Client.send(
      new PutObjectCommand({
        Bucket: destinationBucket,
        Key: syncKey,
        Body: JSON.stringify(tombstone, null, 2),
        ContentType: "application/json",
      }),
    );

    console.info(`[sync-worker] Wrote S3 delete tombstone: ${syncKey}`);
    return;
  }

  // For put operations, copy the object to the sync prefix
  const syncKey = deriveS3SyncKey(syncEvent.key);
  const copySource = `${sourceBucket}/${syncEvent.key}`;

  await s3Client.send(
    new CopyObjectCommand({
      Bucket: destinationBucket,
      Key: syncKey,
      CopySource: copySource,
    }),
  );

  console.info(
    `[sync-worker] Copied S3 object from ${copySource} to ${syncKey}`,
  );
}
