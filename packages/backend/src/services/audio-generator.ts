/**
 * Audio generation service — uses Amazon Polly to synthesize German speech
 * with the neural voice "Vicki" (de-DE) and extract word-level timestamps
 * via speech marks.
 *
 * Provides two core capabilities:
 * 1. Synthesize speech — returns MP3 audio buffer
 * 2. Get speech marks — returns word-level timing data (start/end times)
 */

import {
  PollyClient,
  SynthesizeSpeechCommand,
} from "@aws-sdk/client-polly";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { s3Client } from "../utils/s3.js";
import { getEnv } from "../utils/env.js";

const pollyClient = new PollyClient({
  region: process.env.AWS_REGION || "us-east-1",
});

/** Voice configuration for German neural TTS */
const VOICE_ID = "Vicki";
const LANGUAGE_CODE = "de-DE";
const ENGINE = "neural";

/** A single speech mark entry from Polly's JSON output */
export interface SpeechMark {
  /** The word or token */
  value: string;
  /** Start time in milliseconds */
  time: number;
  /** Type of speech mark (always "word" for our use case) */
  type: string;
  /** Byte offset of the word start in the input text */
  start: number;
  /** Byte offset of the word end in the input text */
  end: number;
}

/** Processed word timing with start and end times in milliseconds */
export interface WordTiming {
  /** The word text */
  word: string;
  /** Start time in milliseconds */
  startTime: number;
  /** End time in milliseconds */
  endTime: number;
}

/** Result from synthesizing speech */
export interface SynthesizeSpeechResult {
  /** MP3 audio data as a Buffer */
  audioBuffer: Buffer;
  /** Content type of the audio */
  contentType: string;
}

/** Result from requesting speech marks */
export interface SpeechMarksResult {
  /** Raw speech mark entries from Polly */
  marks: SpeechMark[];
}

/**
 * Collect a readable stream (or Uint8Array) into a Buffer.
 */
async function streamToBuffer(
  stream: ReadableStream | Blob | Uint8Array | undefined,
): Promise<Buffer> {
  if (!stream) {
    throw new Error("Polly response did not contain an audio stream.");
  }

  // Handle Uint8Array / Buffer directly
  if (stream instanceof Uint8Array) {
    return Buffer.from(stream);
  }

  // Handle Blob (browser-like environments)
  if (stream instanceof Blob) {
    const arrayBuffer = await stream.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  // Handle ReadableStream (Node.js SDK v3 returns this)
  const reader = (stream as ReadableStream<Uint8Array>).getReader();
  const chunks: Uint8Array[] = [];
  let done = false;

  while (!done) {
    const result = await reader.read();
    done = result.done;
    if (result.value) {
      chunks.push(result.value);
    }
  }

  return Buffer.concat(chunks);
}

/**
 * Synthesize German speech from text using Amazon Polly.
 *
 * Uses the neural voice "Vicki" (de-DE) and returns MP3 audio.
 *
 * @param text - German text to synthesize
 * @returns MP3 audio buffer and content type
 */
export async function synthesizeSpeech(
  text: string,
): Promise<SynthesizeSpeechResult> {
  if (!text.trim()) {
    throw new Error("Cannot synthesize speech from empty text.");
  }

  const command = new SynthesizeSpeechCommand({
    Engine: ENGINE,
    VoiceId: VOICE_ID,
    LanguageCode: LANGUAGE_CODE,
    OutputFormat: "mp3",
    Text: text,
  });

  const response = await pollyClient.send(command);

  const audioBuffer = await streamToBuffer(
    response.AudioStream as ReadableStream | Uint8Array | undefined,
  );

  return {
    audioBuffer,
    contentType: response.ContentType || "audio/mpeg",
  };
}

/**
 * Request word-level speech marks from Amazon Polly.
 *
 * Speech marks provide timing data for each word in the text,
 * enabling word-level highlighting during playback.
 *
 * @param text - German text to get speech marks for
 * @returns Array of speech mark entries with word timing
 */
export async function getSpeechMarks(
  text: string,
): Promise<SpeechMarksResult> {
  if (!text.trim()) {
    throw new Error("Cannot get speech marks for empty text.");
  }

  const command = new SynthesizeSpeechCommand({
    Engine: ENGINE,
    VoiceId: VOICE_ID,
    LanguageCode: LANGUAGE_CODE,
    OutputFormat: "json",
    SpeechMarkTypes: ["word"],
    Text: text,
  });

  const response = await pollyClient.send(command);

  const buffer = await streamToBuffer(
    response.AudioStream as ReadableStream | Uint8Array | undefined,
  );

  // Polly returns speech marks as newline-delimited JSON
  const rawText = buffer.toString("utf-8");
  const marks = parseSpeechMarksResponse(rawText);

  return { marks };
}

/**
 * Parse Polly's newline-delimited JSON speech marks response.
 *
 * Each line is a JSON object with: time, type, start, end, value.
 * Example line: {"time":0,"type":"word","start":0,"end":5,"value":"Hallo"}
 *
 * @param rawText - Raw response text from Polly (newline-delimited JSON)
 * @returns Parsed array of SpeechMark entries
 */
export function parseSpeechMarksResponse(rawText: string): SpeechMark[] {
  const lines = rawText.trim().split("\n").filter(Boolean);
  const marks: SpeechMark[] = [];

  for (const line of lines) {
    try {
      const parsed = JSON.parse(line) as Record<string, unknown>;
      marks.push({
        value: typeof parsed.value === "string" ? parsed.value : "",
        time: typeof parsed.time === "number" ? parsed.time : 0,
        type: typeof parsed.type === "string" ? parsed.type : "word",
        start: typeof parsed.start === "number" ? parsed.start : 0,
        end: typeof parsed.end === "number" ? parsed.end : 0,
      });
    } catch {
      // Skip malformed lines
      continue;
    }
  }

  return marks;
}

/**
 * Convert raw speech marks into word timing entries with start and end times.
 *
 * Polly speech marks only provide a start time per word. This function
 * calculates end times by using the next word's start time (or an estimated
 * duration for the last word).
 *
 * @param marks - Raw speech marks from Polly
 * @param totalDurationMs - Optional total audio duration in ms (for last word end time)
 * @returns Array of WordTiming entries with start and end times
 */
export function computeWordTimings(
  marks: SpeechMark[],
  totalDurationMs?: number,
): WordTiming[] {
  if (marks.length === 0) {
    return [];
  }

  const timings: WordTiming[] = [];

  for (let i = 0; i < marks.length; i++) {
    const current = marks[i];
    const next = marks[i + 1];

    const startTime = current.time;
    let endTime: number;

    if (next) {
      // End time is the start of the next word
      endTime = next.time;
    } else if (totalDurationMs !== undefined) {
      // Last word ends at total audio duration
      endTime = totalDurationMs;
    } else {
      // Estimate: last word duration based on character count (~80ms per char)
      const estimatedDuration = Math.max(current.value.length * 80, 200);
      endTime = startTime + estimatedDuration;
    }

    timings.push({
      word: current.value,
      startTime,
      endTime,
    });
  }

  return timings;
}

// ---------------------------------------------------------------------------
// Per-segment audio generation
// ---------------------------------------------------------------------------

/** Input for generating audio for a single segment */
export interface AudioSegmentInput {
  /** The German text to synthesize */
  germanText: string;
  /** Zero-based index of the segment within the content item */
  segmentIndex: number;
}

/** Result of generating audio for a single segment */
export interface AudioSegmentResult {
  /** Zero-based index of the segment */
  segmentIndex: number;
  /** MP3 audio data */
  audioBuffer: Buffer;
  /** MIME content type (e.g. "audio/mpeg") */
  contentType: string;
  /** Word-level timing data for highlighting */
  wordTimings: WordTiming[];
  /** Estimated total duration in milliseconds (from last word timing) */
  durationMs: number;
}

/**
 * Generate per-segment audio clips with word-level timing data.
 *
 * For each segment, calls Amazon Polly to:
 * 1. Synthesize MP3 audio
 * 2. Extract word-level speech marks
 *
 * Returns an array of results containing the audio buffer, word timings,
 * and estimated duration for each segment.
 *
 * @param segments - Array of segment inputs with German text and index
 * @returns Array of AudioSegmentResult with audio and timing data
 */
export async function generateSegmentAudio(
  segments: AudioSegmentInput[],
): Promise<AudioSegmentResult[]> {
  if (segments.length === 0) {
    return [];
  }

  const results: AudioSegmentResult[] = [];

  for (const segment of segments) {
    // Synthesize MP3 audio for this segment
    const speechResult = await synthesizeSpeech(segment.germanText);

    // Get word-level speech marks for timing data
    const marksResult = await getSpeechMarks(segment.germanText);

    // Compute word timings with start/end times
    const wordTimings = computeWordTimings(marksResult.marks);

    // Estimate total duration from the last word's end time
    const durationMs =
      wordTimings.length > 0
        ? wordTimings[wordTimings.length - 1].endTime
        : 0;

    results.push({
      segmentIndex: segment.segmentIndex,
      audioBuffer: speechResult.audioBuffer,
      contentType: speechResult.contentType,
      wordTimings,
      durationMs,
    });
  }

  return results;
}

// ---------------------------------------------------------------------------
// S3 audio storage
// ---------------------------------------------------------------------------

/** Result of storing audio in S3 */
export interface StoreAudioResult {
  /** The S3 key that was written */
  key: string;
}

/**
 * Store generated audio in the S3 media bucket.
 *
 * Key patterns:
 * - Per-segment audio: `content/{contentId}/seg-{segmentIndex}.mp3`
 * - Full content audio: `content/{contentId}/audio.mp3` (when segmentIndex is undefined)
 *
 * @param contentId - The content item ID
 * @param audioBuffer - The audio data to store
 * @param contentType - MIME type of the audio (e.g. "audio/mpeg")
 * @param segmentIndex - Zero-based segment index, or undefined for full content audio
 * @returns The S3 key that was written
 */
export async function storeAudioInS3(
  contentId: string,
  audioBuffer: Buffer | Uint8Array,
  contentType: string,
  segmentIndex?: number,
): Promise<StoreAudioResult> {
  const bucket = getEnv().MEDIA_BUCKET_NAME;

  const key =
    segmentIndex !== undefined
      ? `content/${contentId}/seg-${segmentIndex}.mp3`
      : `content/${contentId}/audio.mp3`;

  await s3Client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: audioBuffer,
      ContentType: contentType,
    }),
  );

  return { key };
}
