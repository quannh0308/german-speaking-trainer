/**
 * Dual-write sync service — after each DynamoDB/S3 write in a Lambda handler,
 * sends an SQS message to the sync queue with operation details.
 * The sync worker Lambda picks up these messages to mirror writes to the
 * sync S3 bucket in local-store-compatible format.
 *
 * This function is fire-and-forget: errors are logged but never thrown,
 * so the primary handler flow is never interrupted by sync failures.
 */

import { SQSClient, SendMessageCommand } from "@aws-sdk/client-sqs";
import { getEnv } from "../utils/env.js";

const sqsClient = new SQSClient({
  region: process.env.AWS_REGION || "us-east-1",
});

/**
 * Describes a write operation that should be synced to the local store.
 */
export interface SyncEvent {
  /** The type of AWS resource that was written to */
  type: "dynamodb-write" | "s3-write";
  /** DynamoDB table name (for dynamodb-write events) */
  table?: string;
  /** S3 bucket name (for s3-write events) */
  bucket?: string;
  /** The key identifying the written item (DynamoDB PK+SK or S3 object key) */
  key: string;
  /** The write operation performed */
  operation: "put" | "update" | "delete";
  /** The item data for DynamoDB puts (not applicable for deletes) */
  data?: Record<string, unknown>;
  /** ISO 8601 timestamp of when the write occurred */
  timestamp: string;
}

/**
 * Send a sync event to the SQS sync queue.
 *
 * This is fire-and-forget: if the SQS send fails, the error is logged
 * but not re-thrown, so the calling handler continues normally.
 */
export async function sendSyncEvent(event: SyncEvent): Promise<void> {
  try {
    const queueUrl = getEnv().SYNC_QUEUE_URL;

    await sqsClient.send(
      new SendMessageCommand({
        QueueUrl: queueUrl,
        MessageBody: JSON.stringify(event),
      }),
    );
  } catch (error) {
    console.error("[dual-write] Failed to send sync event:", error);
  }
}
