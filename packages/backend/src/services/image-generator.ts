/**
 * Image generation service — uses Amazon Bedrock (Titan Image Generator)
 * to generate contextual cover/thumbnail images for Content_Items.
 *
 * Prompt is derived from content topic and title to produce relevant
 * visual context for the Content Browser and audio-only playback.
 */

import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { s3Client } from "../utils/s3.js";
import { getEnv } from "../utils/env.js";
import { contentThumbnailKey } from "@german-trainer/shared";

const bedrockClient = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

const MODEL_ID = "amazon.titan-image-generator-v1";

/** Image dimensions for generated cover images */
const IMAGE_WIDTH = 512;
const IMAGE_HEIGHT = 512;

/** CFG scale controls how closely the image follows the prompt */
const CFG_SCALE = 8.0;

/** Topic-to-visual-context mapping for prompt enrichment */
const TOPIC_VISUAL_CONTEXT: Record<string, string> = {
  political:
    "German parliament building, political speech, Bundestag, European flags, formal setting",
  science:
    "laboratory, scientific research, technology, innovation, modern equipment",
  daily:
    "German city street, café, everyday life, people, warm atmosphere",
};

/**
 * Build an image generation prompt from content topic and title.
 *
 * Combines the content title with topic-specific visual context
 * to produce a descriptive prompt for the image generator.
 *
 * @param topic - The content topic category
 * @param title - The content item title
 * @param description - Optional additional description for context
 * @returns A descriptive prompt string for image generation
 */
export function buildImagePrompt(
  topic: string,
  title: string,
  description?: string,
): string {
  const visualContext =
    TOPIC_VISUAL_CONTEXT[topic] || "German culture, educational setting";

  const parts = [
    `A photorealistic cover image for a German language learning content item.`,
    `Topic: ${title}.`,
    `Visual context: ${visualContext}.`,
    `Style: professional, clean, suitable as a thumbnail or cover image.`,
  ];

  if (description) {
    parts.splice(2, 0, `Description: ${description}.`);
  }

  return parts.join(" ");
}

/** Response structure from Titan Image Generator */
interface TitanImageResponse {
  images?: string[];
}

/**
 * Parse the Bedrock Titan Image Generator response.
 *
 * The response body contains a JSON object with an "images" array
 * of base64-encoded image data strings.
 *
 * @param responseBody - Raw response body string from Bedrock
 * @returns Buffer containing the JPEG image data
 */
export function parseImageResponse(responseBody: string): Buffer {
  let parsed: unknown;
  try {
    parsed = JSON.parse(responseBody);
  } catch {
    throw new Error(
      `Failed to parse Bedrock image generation response as JSON: ${responseBody.substring(0, 200)}`,
    );
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new Error(
      "Bedrock image generation response is not a valid object.",
    );
  }

  const response = parsed as TitanImageResponse;

  if (
    !Array.isArray(response.images) ||
    response.images.length === 0 ||
    typeof response.images[0] !== "string"
  ) {
    throw new Error(
      "Bedrock image generation response missing 'images' array or it is empty.",
    );
  }

  const base64Image = response.images[0];
  return Buffer.from(base64Image, "base64");
}

/** Result from the image generation service */
export interface ImageGenerationResult {
  /** JPEG image data as a Buffer */
  imageBuffer: Buffer;
  /** MIME content type */
  contentType: string;
  /** The prompt that was used for generation */
  prompt: string;
}

/**
 * Generate a contextual cover image using Amazon Bedrock (Titan Image Generator).
 *
 * Invokes the Titan Image Generator model with a prompt derived from
 * the content topic and title. Returns JPEG image data suitable for
 * use as a thumbnail or cover image.
 *
 * @param topic - The content topic category (political, science, daily)
 * @param title - The content item title
 * @param description - Optional additional description for richer context
 * @returns Generated image buffer, content type, and the prompt used
 */
export async function generateImage(
  topic: string,
  title: string,
  description?: string,
): Promise<ImageGenerationResult> {
  const prompt = buildImagePrompt(topic, title, description);

  const requestBody = JSON.stringify({
    taskType: "TEXT_IMAGE",
    textToImageParams: {
      text: prompt,
    },
    imageGenerationConfig: {
      numberOfImages: 1,
      height: IMAGE_HEIGHT,
      width: IMAGE_WIDTH,
      cfgScale: CFG_SCALE,
    },
  });

  const command = new InvokeModelCommand({
    modelId: MODEL_ID,
    contentType: "application/json",
    accept: "application/json",
    body: new TextEncoder().encode(requestBody),
  });

  const response = await bedrockClient.send(command);

  let responseBody: string;
  const body = response.body;
  if (typeof body === "string") {
    responseBody = body;
  } else if (body instanceof Uint8Array || Buffer.isBuffer(body)) {
    responseBody = Buffer.from(body).toString("utf-8");
  } else if (body && typeof (body as any).transformToByteArray === "function") {
    const bytes = await (body as any).transformToByteArray();
    responseBody = Buffer.from(bytes).toString("utf-8");
  } else {
    const chunks: Uint8Array[] = [];
    for await (const chunk of body as any) {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
    }
    responseBody = Buffer.concat(chunks).toString("utf-8");
  }
  const imageBuffer = parseImageResponse(responseBody);

  return {
    imageBuffer,
    contentType: "image/jpeg",
    prompt,
  };
}

// ---------------------------------------------------------------------------
// S3 image storage
// ---------------------------------------------------------------------------

/** Result of storing an image in S3 */
export interface StoreImageResult {
  /** The S3 key that was written */
  key: string;
}

/**
 * Store a generated cover image in the S3 media bucket.
 *
 * Key pattern: `content/{contentId}.jpg`
 *
 * @param contentId - The content item ID
 * @param imageBuffer - The JPEG image data to store
 * @returns The S3 key that was written
 */
export async function storeImageInS3(
  contentId: string,
  imageBuffer: Buffer | Uint8Array,
): Promise<StoreImageResult> {
  const bucket = getEnv().MEDIA_BUCKET_NAME;
  const key = contentThumbnailKey(contentId);

  await s3Client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: imageBuffer,
      ContentType: "image/jpeg",
    }),
  );

  return { key };
}
