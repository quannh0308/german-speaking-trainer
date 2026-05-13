/**
 * Dual-storage utility for the CLI import pipeline.
 *
 * Stores imported content assets in both:
 * - Local_Store: data/content/ directory (JSON metadata + media files)
 * - Remote_Store: DynamoDB (ContentItem + ContentSegments) + S3 (media files)
 *
 * This ensures the local filesystem is always a complete mirror of AWS state,
 * enabling full recovery if the AWS account is terminated.
 */

import { copyFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { readFile } from "node:fs/promises";

import {
  createS3Client,
  createDocumentClient,
  getMediaBucketName,
  getContentTableName,
} from "./aws-clients.js";
import {
  writeJsonFile,
  getContentDir,
  getMediaDir,
  ensureDir,
} from "./local-store.js";
import type { LicenseType, TopicCategory, DifficultyLevel } from "../commands/import-content.js";
import type { TranslatedImportSegment } from "./translation.js";

// --- Types ---

export interface StoreOptions {
  contentId: string;
  title: string;
  topic: TopicCategory;
  difficulty: DifficultyLevel;
  mediaType: "video" | "audio-with-image";
  license: LicenseType;
  sourceAttribution: string;
  mediaFilePath: string;
  thumbnailPath: string;
  segments: TranslatedImportSegment[];
}

export interface ContentItemMetadata {
  PK: string;
  SK: string;
  title: string;
  topic: TopicCategory;
  difficulty: DifficultyLevel;
  mediaType: "video" | "audio-with-image";
  mediaUrl: string;
  coverImageUrl: string;
  license: LicenseType;
  sourceAttribution: string;
  monetizable: boolean;
  totalSegments: number;
  maxScore: number;
  createdAt: string;
}

export interface ContentSegmentRecord {
  PK: string;
  SK: string;
  germanText: string;
  englishTranslation: string;
  startTime: number;
  endTime: number;
  words: Array<{ german: string; english: string; startTime: number; endTime: number }>;
}

// --- Helpers ---

/**
 * Determines whether content with the given license is monetizable.
 *
 * - "owned" and "public-domain" → true
 * - "personal-use-only" and "cc-educational" → false
 */
export function isMonetizable(license: LicenseType): boolean {
  return license === "owned" || license === "public-domain";
}

/**
 * Calculates the maximum achievable score for a content item.
 * Score is based on total character count across all segments.
 */
export function calculateMaxScore(segments: TranslatedImportSegment[]): number {
  return segments.reduce((total, seg) => total + seg.germanText.length, 0);
}

/**
 * Determines the media file extension for local storage.
 * Falls back to .mp4 for video and .mp3 for audio.
 */
export function getMediaExtension(mediaFilePath: string, mediaType: "video" | "audio-with-image"): string {
  const ext = extname(mediaFilePath).toLowerCase();
  if (ext) return ext;
  return mediaType === "video" ? ".mp4" : ".mp3";
}

// --- Local Store ---

/**
 * Stores content metadata JSON in data/content/{contentId}.json
 */
async function storeLocalMetadata(
  contentId: string,
  metadata: ContentItemMetadata,
  segments: ContentSegmentRecord[],
): Promise<void> {
  const contentDir = await getContentDir();
  const filePath = join(contentDir, `${contentId}.json`);

  const localData = {
    contentItem: metadata,
    segments,
  };

  await writeJsonFile(filePath, localData);
}

/**
 * Copies the media file to data/content/media/{contentId}.{ext}
 */
async function storeLocalMedia(
  contentId: string,
  mediaFilePath: string,
  mediaType: "video" | "audio-with-image",
): Promise<string> {
  const mediaDir = await getMediaDir();
  await ensureDir(mediaDir);

  const ext = getMediaExtension(mediaFilePath, mediaType);
  const destPath = join(mediaDir, `${contentId}${ext}`);
  await copyFile(mediaFilePath, destPath);
  return destPath;
}

/**
 * Copies the thumbnail to data/content/media/{contentId}.jpg
 */
async function storeLocalThumbnail(
  contentId: string,
  thumbnailPath: string,
): Promise<string> {
  const mediaDir = await getMediaDir();
  await ensureDir(mediaDir);

  const destPath = join(mediaDir, `${contentId}.jpg`);
  await copyFile(thumbnailPath, destPath);
  return destPath;
}

// --- Remote Store (S3) ---

/**
 * Uploads a file to the S3 media bucket.
 */
async function uploadToS3(
  s3Key: string,
  filePath: string,
  contentType: string,
): Promise<void> {
  const s3 = createS3Client();
  const bucket = getMediaBucketName();
  const body = await readFile(filePath);

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: s3Key,
    Body: body,
    ContentType: contentType,
  });

  await s3.send(command);
}

/**
 * Uploads the media file to S3 under content/{contentId}.{ext}
 */
async function uploadMediaToS3(
  contentId: string,
  mediaFilePath: string,
  mediaType: "video" | "audio-with-image",
): Promise<string> {
  const ext = getMediaExtension(mediaFilePath, mediaType);
  const s3Key = `content/${contentId}${ext}`;
  const contentType = mediaType === "video" ? "video/mp4" : "audio/mpeg";

  await uploadToS3(s3Key, mediaFilePath, contentType);
  return s3Key;
}

/**
 * Uploads the thumbnail to S3 under content/{contentId}.jpg
 */
async function uploadThumbnailToS3(
  contentId: string,
  thumbnailPath: string,
): Promise<string> {
  const s3Key = `content/${contentId}.jpg`;
  await uploadToS3(s3Key, thumbnailPath, "image/jpeg");
  return s3Key;
}

// --- Remote Store (DynamoDB) ---

/**
 * Writes the ContentItem record to DynamoDB.
 */
async function writeContentItemToDynamo(metadata: ContentItemMetadata): Promise<void> {
  const docClient = createDocumentClient();
  const tableName = getContentTableName();

  const command = new PutCommand({
    TableName: tableName,
    Item: metadata,
  });

  await docClient.send(command);
}

/**
 * Writes all ContentSegment records to DynamoDB.
 */
async function writeSegmentsToDynamo(segments: ContentSegmentRecord[]): Promise<void> {
  const docClient = createDocumentClient();
  const tableName = getContentTableName();

  for (const segment of segments) {
    const command = new PutCommand({
      TableName: tableName,
      Item: segment,
    });
    await docClient.send(command);
  }
}

// --- Orchestrator ---

/**
 * Stores all imported content assets in both Local_Store and Remote_Store.
 *
 * Local_Store:
 *  - data/content/{contentId}.json — metadata + segments
 *  - data/content/media/{contentId}.mp4 or .mp3 — media file
 *  - data/content/media/{contentId}.jpg — thumbnail
 *
 * Remote_Store:
 *  - S3: content/{contentId}.{ext} — media file
 *  - S3: content/{contentId}.jpg — thumbnail
 *  - DynamoDB: ContentItem (PK=CONTENT#{id}, SK=META)
 *  - DynamoDB: ContentSegments (PK=CONTENT#{id}, SK=SEG#{index})
 */
export async function storeImportedContent(options: StoreOptions): Promise<void> {
  const {
    contentId,
    title,
    topic,
    difficulty,
    mediaType,
    license,
    sourceAttribution,
    mediaFilePath,
    thumbnailPath,
    segments,
  } = options;

  const monetizable = isMonetizable(license);
  const maxScore = calculateMaxScore(segments);
  const createdAt = new Date().toISOString();

  // Build S3 keys for URL references
  const mediaExt = getMediaExtension(mediaFilePath, mediaType);
  const mediaS3Key = `content/${contentId}${mediaExt}`;
  const thumbnailS3Key = `content/${contentId}.jpg`;

  // Build ContentItem metadata
  const contentItem: ContentItemMetadata = {
    PK: `CONTENT#${contentId}`,
    SK: "META",
    title,
    topic,
    difficulty,
    mediaType,
    mediaUrl: mediaS3Key,
    coverImageUrl: thumbnailS3Key,
    license,
    sourceAttribution,
    monetizable,
    totalSegments: segments.length,
    maxScore,
    createdAt,
  };

  // Build ContentSegment records
  const segmentRecords: ContentSegmentRecord[] = segments.map((seg, index) => ({
    PK: `CONTENT#${contentId}`,
    SK: `SEG#${String(index).padStart(4, "0")}`,
    germanText: seg.germanText,
    englishTranslation: seg.englishTranslation,
    startTime: seg.words[0]?.startTime ?? 0,
    endTime: seg.words[seg.words.length - 1]?.endTime ?? 0,
    words: seg.words.map((w) => ({
      german: w.german,
      english: w.english,
      startTime: w.startTime,
      endTime: w.endTime,
    })),
  }));

  // --- Local Store ---
  await storeLocalMetadata(contentId, contentItem, segmentRecords);
  await storeLocalMedia(contentId, mediaFilePath, mediaType);
  await storeLocalThumbnail(contentId, thumbnailPath);

  // --- Remote Store (S3) ---
  await uploadMediaToS3(contentId, mediaFilePath, mediaType);
  await uploadThumbnailToS3(contentId, thumbnailPath);

  // --- Remote Store (DynamoDB) ---
  await writeContentItemToDynamo(contentItem);
  await writeSegmentsToDynamo(segmentRecords);
}
