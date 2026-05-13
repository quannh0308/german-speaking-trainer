/**
 * POST /tts — Generate speech audio for a German word or phrase.
 *
 * Uses Amazon Polly with a German (de-DE) neural voice (Vicki).
 * Caches generated audio in S3 for repeated requests.
 * Returns a presigned S3 URL for audio playback.
 */

import type { APIGatewayProxyHandler } from "aws-lambda";
import {
  PollyClient,
  SynthesizeSpeechCommand,
} from "@aws-sdk/client-polly";
import { getCachedTtsUrl, cacheTtsAudio } from "../services/tts-cache.js";

const pollyClient = new PollyClient({
  region: process.env.AWS_REGION || "us-east-1",
});

export const handler: APIGatewayProxyHandler = async (event) => {
  try {
    // Parse request body
    if (!event.body) {
      return response(400, { error: "Request body is required." });
    }

    let body: unknown;
    try {
      body = JSON.parse(event.body);
    } catch {
      return response(400, { error: "Invalid JSON in request body." });
    }

    if (typeof body !== "object" || body === null) {
      return response(400, { error: "Request body must be a JSON object." });
    }

    const { text } = body as Record<string, unknown>;

    // Validate required field
    if (!text || typeof text !== "string" || !text.trim()) {
      return response(400, {
        error: "Field 'text' is required and must be a non-empty string.",
      });
    }

    const normalizedText = text.trim();

    // Check S3 TTS cache first
    const cachedUrl = await getCachedTtsUrl(normalizedText);
    if (cachedUrl) {
      return response(200, {
        text: normalizedText,
        audioUrl: cachedUrl,
        cached: true,
      });
    }

    // Invoke Polly to synthesize speech
    const synthesizeCommand = new SynthesizeSpeechCommand({
      Text: normalizedText,
      VoiceId: "Vicki",
      Engine: "neural",
      LanguageCode: "de-DE",
      OutputFormat: "mp3",
    });

    const pollyResponse = await pollyClient.send(synthesizeCommand);

    if (!pollyResponse.AudioStream) {
      throw new Error("Polly did not return an audio stream.");
    }

    // Convert the audio stream to a Uint8Array
    const audioBuffer = await streamToUint8Array(pollyResponse.AudioStream);

    // Cache the audio in S3 and get a presigned URL
    const audioUrl = await cacheTtsAudio(normalizedText, audioBuffer);

    return response(200, {
      text: normalizedText,
      audioUrl,
      cached: false,
    });
  } catch (err) {
    console.error("Error in TTS handler:", err);
    return response(500, { error: "Internal server error" });
  }
};

/**
 * Convert a readable stream (from Polly) to a Uint8Array.
 */
async function streamToUint8Array(
  stream: unknown,
): Promise<Uint8Array> {
  // The Polly AudioStream can be a Blob, ReadableStream, or Buffer-like
  if (stream instanceof Uint8Array) {
    return stream;
  }

  if (stream instanceof Buffer) {
    return new Uint8Array(stream);
  }

  // Handle Node.js Readable streams (common in Lambda environment)
  if (
    typeof stream === "object" &&
    stream !== null &&
    "transformToByteArray" in stream &&
    typeof (stream as { transformToByteArray: unknown }).transformToByteArray === "function"
  ) {
    return (stream as { transformToByteArray: () => Promise<Uint8Array> }).transformToByteArray();
  }

  // Fallback: collect chunks from async iterable
  const chunks: Uint8Array[] = [];
  for await (const chunk of stream as AsyncIterable<Uint8Array>) {
    chunks.push(chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk as ArrayBuffer));
  }

  const totalLength = chunks.reduce((sum, c) => sum + c.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

function response(statusCode: number, body: unknown) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
    },
    body: JSON.stringify(body),
  };
}
