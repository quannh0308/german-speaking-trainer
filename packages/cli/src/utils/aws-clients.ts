import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { S3Client } from "@aws-sdk/client-s3";

/**
 * AWS client configuration resolved from environment variables.
 *
 * Environment variables:
 *  - AWS_REGION: AWS region (default: 'us-east-1')
 *  - AWS_PROFILE: AWS credentials profile (optional, for local dev)
 *  - DYNAMODB_TABLE_PREFIX: Prefix for DynamoDB table names (default: 'GermanTrainer')
 *  - S3_BUCKET_PREFIX: Prefix for S3 bucket names (default: 'germantrainer')
 */

// --- Configuration ---

export function getRegion(): string {
  return process.env.AWS_REGION ?? "us-east-1";
}

export function getTablePrefix(): string {
  return process.env.DYNAMODB_TABLE_PREFIX ?? "GermanTrainer";
}

export function getBucketPrefix(): string {
  return process.env.S3_BUCKET_PREFIX ?? "germantrainer";
}

// --- Client Factories ---

/**
 * Creates a raw DynamoDB client configured from environment.
 */
export function createDynamoDBClient(): DynamoDBClient {
  const config: ConstructorParameters<typeof DynamoDBClient>[0] = {
    region: getRegion(),
  };

  if (process.env.AWS_PROFILE) {
    // When AWS_PROFILE is set, the SDK automatically uses it via the
    // credential provider chain — no explicit credential config needed.
  }

  return new DynamoDBClient(config);
}

/**
 * Creates a DynamoDB DocumentClient (high-level marshalling/unmarshalling).
 */
export function createDocumentClient(): DynamoDBDocumentClient {
  const client = createDynamoDBClient();
  return DynamoDBDocumentClient.from(client, {
    marshallOptions: {
      removeUndefinedValues: true,
      convertClassInstanceToMap: true,
    },
    unmarshallOptions: {
      wrapNumbers: false,
    },
  });
}

/**
 * Creates an S3 client configured from environment.
 */
export function createS3Client(): S3Client {
  const config: ConstructorParameters<typeof S3Client>[0] = {
    region: getRegion(),
  };

  return new S3Client(config);
}

// --- Table Name Helpers ---

/**
 * DynamoDB table names derived from the prefix.
 * Matches CDK naming: `${stackName}-Content`, `${stackName}-Scores`, etc.
 */
export function getContentTableName(): string {
  return `${getTablePrefix()}-Content`;
}

export function getScoresTableName(): string {
  return `${getTablePrefix()}-Scores`;
}

export function getExercisesTableName(): string {
  return `${getTablePrefix()}-Exercises`;
}

export function getTranslationsTableName(): string {
  return `${getTablePrefix()}-Translations`;
}

/**
 * Returns all DynamoDB table names as an object for iteration.
 */
export function getAllTableNames() {
  return {
    content: getContentTableName(),
    scores: getScoresTableName(),
    exercises: getExercisesTableName(),
    translations: getTranslationsTableName(),
  } as const;
}

// --- Bucket Name Helpers ---

/**
 * S3 bucket names derived from the prefix.
 * Matches CDK naming: `${stackName.toLowerCase()}-media`, etc.
 */
export function getMediaBucketName(): string {
  return `${getBucketPrefix()}-media`;
}

export function getRecordingsBucketName(): string {
  return `${getBucketPrefix()}-recordings`;
}

export function getTtsCacheBucketName(): string {
  return `${getBucketPrefix()}-audio-cache`;
}

/**
 * Returns all S3 bucket names as an object for iteration.
 */
export function getAllBucketNames() {
  return {
    media: getMediaBucketName(),
    recordings: getRecordingsBucketName(),
    ttsCache: getTtsCacheBucketName(),
  } as const;
}
