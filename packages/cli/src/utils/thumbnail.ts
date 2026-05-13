/**
 * Thumbnail extraction utility for the CLI import tool.
 *
 * Handles two cases:
 * 1. Video files — extracts a frame at 10% of the video duration using ffmpeg
 * 2. Audio-only files — generates a contextual cover image via Bedrock (Titan Image Generator)
 */

import { execFile } from "node:child_process";
import { join } from "node:path";
import { writeFile } from "node:fs/promises";
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { getAudioDuration } from "./audio-extract.js";
import { getRegion } from "./aws-clients.js";

// --- Types ---

export interface ThumbnailOptions {
  /** Path to the source media file (video or audio) */
  filePath: string;
  /** Directory where the thumbnail will be saved */
  outputDir: string;
  /** Whether the source file is a video (true) or audio-only (false) */
  isVideo: boolean;
  /** Content topic category for image generation prompt */
  topic: string;
  /** Content title for image generation prompt */
  title: string;
}

// --- Constants ---

const MODEL_ID = "amazon.titan-image-generator-v1";
const IMAGE_WIDTH = 512;
const IMAGE_HEIGHT = 512;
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

// --- Video Thumbnail Extraction ---

/**
 * Extracts a single frame from a video at 10% of its total duration using ffmpeg.
 *
 * @param filePath - Path to the video file
 * @param outputDir - Directory where the thumbnail JPEG will be saved
 * @returns Path to the extracted thumbnail image
 */
export async function extractVideoThumbnail(
  filePath: string,
  outputDir: string,
): Promise<string> {
  const durationMs = await getAudioDuration(filePath);
  const seekTimeSeconds = (durationMs / 1000) * 0.1;
  const outputPath = join(outputDir, "thumbnail.jpg");

  return new Promise<string>((resolve, reject) => {
    execFile(
      "ffmpeg",
      [
        "-ss",
        seekTimeSeconds.toFixed(3),
        "-i",
        filePath,
        "-vframes",
        "1",
        "-q:v",
        "2",
        "-y",
        outputPath,
      ],
      { maxBuffer: 10 * 1024 * 1024 },
      (error, _stdout, stderr) => {
        if (error) {
          const message = stderr?.trim() || error.message;
          reject(new Error(`ffmpeg thumbnail extraction failed: ${message}`));
          return;
        }

        resolve(outputPath);
      },
    );
  });
}

// --- Bedrock Image Generation ---

/**
 * Builds an image generation prompt from content topic and title.
 *
 * @param topic - The content topic category
 * @param title - The content item title
 * @returns A descriptive prompt string for image generation
 */
export function buildImagePrompt(topic: string, title: string): string {
  const visualContext =
    TOPIC_VISUAL_CONTEXT[topic] || "German culture, educational setting";

  return [
    `A photorealistic cover image for a German language learning content item.`,
    `Topic: ${title}.`,
    `Visual context: ${visualContext}.`,
    `Style: professional, clean, suitable as a thumbnail or cover image.`,
  ].join(" ");
}

/** Response structure from Titan Image Generator */
interface TitanImageResponse {
  images?: string[];
}

/**
 * Parses the Bedrock Titan Image Generator response body.
 *
 * @param responseBody - Raw JSON response string from Bedrock
 * @returns Buffer containing the JPEG image data
 */
export function parseImageResponse(responseBody: string): Buffer {
  let parsed: unknown;
  try {
    parsed = JSON.parse(responseBody);
  } catch {
    throw new Error(
      `Failed to parse Bedrock image response as JSON: ${responseBody.substring(0, 200)}`,
    );
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Bedrock image response is not a valid object.");
  }

  const response = parsed as TitanImageResponse;

  if (
    !Array.isArray(response.images) ||
    response.images.length === 0 ||
    typeof response.images[0] !== "string"
  ) {
    throw new Error(
      "Bedrock image response missing 'images' array or it is empty.",
    );
  }

  return Buffer.from(response.images[0], "base64");
}

/**
 * Generates a contextual cover image using Amazon Bedrock (Titan Image Generator)
 * and saves it to the output directory.
 *
 * @param topic - The content topic category
 * @param title - The content item title
 * @param outputDir - Directory where the generated image will be saved
 * @returns Path to the generated thumbnail image
 */
export async function generateCoverImage(
  topic: string,
  title: string,
  outputDir: string,
): Promise<string> {
  const bedrockClient = new BedrockRuntimeClient({
    region: getRegion(),
  });

  const prompt = buildImagePrompt(topic, title);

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
  const responseBody = new TextDecoder().decode(response.body);
  const imageBuffer = parseImageResponse(responseBody);

  const outputPath = join(outputDir, "thumbnail.jpg");
  await writeFile(outputPath, imageBuffer);

  return outputPath;
}

// --- Main Entry Point ---

/**
 * Extracts or generates a thumbnail for the imported content.
 *
 * - For video files: extracts a frame at 10% of the video duration using ffmpeg
 * - For audio-only files: generates a contextual cover image via Bedrock
 *
 * @param options - Thumbnail extraction options
 * @returns Path to the thumbnail image file
 */
export async function extractThumbnail(
  options: ThumbnailOptions,
): Promise<string> {
  if (options.isVideo) {
    return extractVideoThumbnail(options.filePath, options.outputDir);
  }

  return generateCoverImage(options.topic, options.title, options.outputDir);
}
