/**
 * Streaming Transcribe service — fast pronunciation scoring (2-3s vs 15-30s batch).
 * Reads audio from S3, streams to Transcribe, returns per-word confidence.
 */

import {
  TranscribeStreamingClient,
  StartStreamTranscriptionCommand,
  MediaEncoding,
} from "@aws-sdk/client-transcribe-streaming";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { s3Client } from "../utils/s3.js";

const client = new TranscribeStreamingClient({
  region: process.env.AWS_REGION || "us-east-1",
});

export interface TranscriptionResult {
  transcribedText: string;
  confidence: number;
  words: Array<{ word: string; confidence: number; startTime: number; endTime: number }>;
}

/**
 * Stream audio from S3 to Transcribe Streaming and get per-word results.
 */
export async function transcribeStreaming(
  bucket: string,
  key: string,
): Promise<TranscriptionResult> {
  // Read audio from S3
  const s3Response = await s3Client.send(
    new GetObjectCommand({ Bucket: bucket, Key: key })
  );

  if (!s3Response.Body) {
    throw new Error("Empty audio file in S3");
  }

  const audioBytes = await s3Response.Body.transformToByteArray();

  // Create an async generator that yields audio chunks
  async function* audioStream() {
    const CHUNK_SIZE = 4096;
    for (let i = 0; i < audioBytes.length; i += CHUNK_SIZE) {
      yield {
        AudioEvent: {
          AudioChunk: audioBytes.slice(i, i + CHUNK_SIZE),
        },
      };
    }
  }

  // Start streaming transcription
  const command = new StartStreamTranscriptionCommand({
    LanguageCode: "de-DE",
    MediaEncoding: MediaEncoding.OGG_OPUS, // webm/opus format
    MediaSampleRateHertz: 48000,
    AudioStream: audioStream(),
  });

  const response = await client.send(command);

  // Collect results from the stream
  const words: TranscriptionResult["words"] = [];
  let fullText = "";

  if (response.TranscriptResultStream) {
    for await (const event of response.TranscriptResultStream) {
      if (event.TranscriptEvent?.Transcript?.Results) {
        for (const result of event.TranscriptEvent.Transcript.Results) {
          if (result.IsPartial) continue; // Skip partial results

          for (const alt of result.Alternatives ?? []) {
            if (alt.Transcript) {
              fullText = alt.Transcript;
            }
            for (const item of alt.Items ?? []) {
              if (item.Type === "pronunciation" && item.Content) {
                words.push({
                  word: item.Content,
                  confidence: item.Confidence ?? 0,
                  startTime: item.StartTime ?? 0,
                  endTime: item.EndTime ?? 0,
                });
              }
            }
          }
        }
      }
    }
  }

  const avgConfidence = words.length > 0
    ? words.reduce((sum, w) => sum + w.confidence, 0) / words.length
    : 0;

  return {
    transcribedText: fullText,
    confidence: avgConfidence,
    words,
  };
}
