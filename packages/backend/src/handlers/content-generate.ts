/**
 * POST /content/generate handler — orchestrates the full content generation pipeline:
 *   1. Generate German text (Bedrock/Claude)
 *   2. Generate English translations (Bedrock/Claude)
 *   3. Generate Polly audio with word-level timestamps
 *   4. Generate cover image (Bedrock/Titan)
 *   5. Store ContentItem + ContentSegments in DynamoDB
 *   6. Store audio segments and cover image in S3
 *   7. Trigger dual-write sync event
 */

import { randomUUID } from "node:crypto";
import type { APIGatewayProxyHandler } from "aws-lambda";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";
import {
  generateContent,
  type Topic,
  type DifficultyLevel,
} from "../services/content-generator.js";
import {
  generateTranslations,
  type TranslationInput,
} from "../services/translation-generator.js";
import {
  generateSegmentAudio,
  storeAudioInS3,
  type AudioSegmentInput,
} from "../services/audio-generator.js";
import {
  generateImage,
  storeImageInS3,
} from "../services/image-generator.js";
import { sendSyncEvent } from "../services/dual-write.js";
import { corsHeaders } from "../utils/cors.js";

const VALID_TOPICS: Topic[] = ["political", "science", "daily", "travel", "food", "sports", "culture", "technology"];
const VALID_DIFFICULTIES: DifficultyLevel[] = [
  "beginner",
  "intermediate",
  "advanced",
];

interface GenerateRequestBody {
  topic: Topic;
  difficulty: DifficultyLevel;
}

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    const env = getEnv();
    const tableName = env.CONTENT_TABLE_NAME;

    // Parse and validate request body
    if (!event.body) {
      return response(400, { error: "Request body is required." });
    }

    let body: GenerateRequestBody;
    try {
      body = JSON.parse(event.body) as GenerateRequestBody;
    } catch {
      return response(400, { error: "Invalid JSON in request body." });
    }

    if (!body.topic || !VALID_TOPICS.includes(body.topic)) {
      return response(400, {
        error: `Invalid topic. Must be one of: ${VALID_TOPICS.join(", ")}`,
      });
    }

    if (!body.difficulty || !VALID_DIFFICULTIES.includes(body.difficulty)) {
      return response(400, {
        error: `Invalid difficulty. Must be one of: ${VALID_DIFFICULTIES.join(", ")}`,
      });
    }

    const contentId = randomUUID();

    // Step 1: Generate German text
    const generated = await generateContent(body.topic, body.difficulty);

    // Step 2: Generate English translations
    // Build translation inputs from generated segments (use placeholder timings;
    // actual timings come from Polly in step 3)
    const translationInputs: TranslationInput[] = generated.segments.map(
      (seg, index) => ({
        germanText: seg.germanText,
        words: seg.words,
        startTime: index * 10000, // placeholder — overwritten after audio gen
        endTime: (index + 1) * 10000,
      }),
    );

    const translations = await generateTranslations(translationInputs);

    // Step 3: Generate Polly audio with word-level timestamps
    const audioInputs: AudioSegmentInput[] = generated.segments.map(
      (seg, index) => ({
        germanText: seg.germanText,
        segmentIndex: index,
      }),
    );

    const audioResults = await generateSegmentAudio(audioInputs);

    // Step 4: Generate cover image (optional — skip if model unavailable)
    let imageStoreResult: { key: string } | null = null;
    try {
      const imageResult = await generateImage(
        body.topic,
        generated.title,
      );
      imageStoreResult = await storeImageInS3(
        contentId,
        imageResult.imageBuffer,
      );
    } catch (imgErr) {
      console.warn("Image generation skipped:", (imgErr as Error).message);
    }

    // Step 5: Store audio segments in S3
    for (const audioSeg of audioResults) {
      await storeAudioInS3(
        contentId,
        audioSeg.audioBuffer,
        audioSeg.contentType,
        audioSeg.segmentIndex,
      );
    }

    // Step 6: Build and store ContentItem + ContentSegments in DynamoDB
    // Compute segment boundaries from audio timing
    let cumulativeTime = 0;
    const segmentRecords = generated.segments.map((seg, index) => {
      const audioSeg = audioResults[index];
      const translatedSeg = translations.segments[index];

      const startTime = cumulativeTime;
      const endTime = cumulativeTime + (audioSeg?.durationMs ?? 0);
      cumulativeTime = endTime;

      // Build word-level data merging translations + audio timings
      const words = seg.words.map((word, wordIdx) => {
        const timing = audioSeg?.wordTimings[wordIdx];
        const translation = translatedSeg?.words[wordIdx];

        return {
          german: word,
          english: translation?.english ?? word,
          startTime: timing?.startTime ?? 0,
          endTime: timing?.endTime ?? 0,
        };
      });

      return {
        pk: `CONTENT#${contentId}`,
        sk: `SEG#${index}`,
        germanText: seg.germanText,
        englishTranslation: translatedSeg?.englishTranslation ?? "",
        startTime,
        endTime,
        words,
      };
    });

    // Calculate max score: sum of character lengths excluding whitespace across all segments
    const maxScore = segmentRecords.reduce(
      (sum, seg) => sum + seg.germanText.replace(/\s/g, "").length,
      0,
    );

    // The media URL points to the first segment audio (or could be a combined file)
    const mediaUrl = `content/${contentId}/seg-0.mp3`;

    const contentItem = {
      pk: `CONTENT#${contentId}`,
      sk: "META",
      id: contentId,
      title: generated.title,
      topic: body.topic,
      difficulty: body.difficulty,
      mediaType: "audio-with-image",
      mediaUrl,
      coverImageUrl: imageStoreResult?.key ?? "",
      license: "owned",
      sourceAttribution: "AI-generated",
      monetizable: true,
      totalSegments: segmentRecords.length,
      maxScore,
      createdAt: new Date().toISOString(),
    };

    // Write ContentItem META record
    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: contentItem,
      }),
    );

    // Write ContentSegment records
    for (const segment of segmentRecords) {
      await docClient.send(
        new PutCommand({
          TableName: tableName,
          Item: segment,
        }),
      );
    }

    // Step 7: Trigger dual-write sync events
    await sendSyncEvent({
      type: "dynamodb-write",
      table: tableName,
      key: `CONTENT#${contentId}#META`,
      operation: "put",
      data: contentItem,
      timestamp: new Date().toISOString(),
    });

    for (const segment of segmentRecords) {
      await sendSyncEvent({
        type: "dynamodb-write",
        table: tableName,
        key: `CONTENT#${contentId}#${segment.SK}`,
        operation: "put",
        data: segment,
        timestamp: new Date().toISOString(),
      });
    }

    // Sync S3 writes (cover image + audio segments)
    if (imageStoreResult) {
      await sendSyncEvent({
        type: "s3-write",
        bucket: env.MEDIA_BUCKET_NAME,
        key: imageStoreResult.key,
        operation: "put",
        timestamp: new Date().toISOString(),
      });
    }

    for (const audioSeg of audioResults) {
      await sendSyncEvent({
        type: "s3-write",
        bucket: env.MEDIA_BUCKET_NAME,
        key: `content/${contentId}/seg-${audioSeg.segmentIndex}.mp3`,
        operation: "put",
        timestamp: new Date().toISOString(),
      });
    }

    return response(201, {
      contentId,
      content: contentItem,
      totalSegments: segmentRecords.length,
      maxScore,
    });
  } catch (err) {
    console.error("Error generating content:", err);
    return response(500, { error: "Internal server error" });
  }
};

function response(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders(),
    },
    body: JSON.stringify(body),
  };
}
