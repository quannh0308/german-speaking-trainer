import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import {
  TranscribeClient,
  StartTranscriptionJobCommand,
  GetTranscriptionJobCommand,
  TranscriptionJobStatus,
  type TranscriptionJob,
  type LanguageCode,
  type MediaFormat,
} from "@aws-sdk/client-transcribe";
import { createS3Client, getMediaBucketName, getRegion } from "./aws-clients.js";

// --- Types ---

export interface TranscribeWord {
  word: string;
  startTime: number;
  endTime: number;
}

export interface TranscriptionSegment {
  germanText: string;
  words: TranscribeWord[];
  startTime: number;
  endTime: number;
}

export interface TranscriptionResult {
  segments: TranscriptionSegment[];
}

export interface TranscribeOptions {
  /** Language code for transcription (default: "de-DE") */
  languageCode?: string;
  /** S3 bucket to upload audio for transcription (default: media bucket) */
  bucket?: string;
  /** Polling interval in ms (default: 5000) */
  pollIntervalMs?: number;
  /** Maximum polling attempts before timeout (default: 120) */
  maxPollAttempts?: number;
}

// --- Constants ---

const DEFAULT_LANGUAGE_CODE = "de-DE";
const DEFAULT_POLL_INTERVAL_MS = 5000;
const DEFAULT_MAX_POLL_ATTEMPTS = 120;

/**
 * Maximum time gap (in seconds) between words before starting a new segment.
 */
const SEGMENT_GAP_THRESHOLD_S = 1.5;

// --- Transcribe Client Factory ---

/**
 * Creates an Amazon Transcribe client configured from environment.
 */
export function createTranscribeClient(): TranscribeClient {
  return new TranscribeClient({ region: getRegion() });
}

// --- Auto-Transcription ---

/**
 * Transcribes an audio file using Amazon Transcribe.
 *
 * Pipeline:
 * 1. Upload audio to S3
 * 2. Start a transcription job
 * 3. Poll until completion
 * 4. Fetch and parse results with word-level timestamps
 *
 * @param audioPath - Local path to the audio file
 * @param options - Transcription options
 * @returns Parsed transcription result with segments and word timestamps
 */
export async function transcribeAudio(
  audioPath: string,
  options: TranscribeOptions = {}
): Promise<TranscriptionResult> {
  const bucket = options.bucket ?? getMediaBucketName();
  const languageCode = options.languageCode ?? DEFAULT_LANGUAGE_CODE;
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
  const maxPollAttempts = options.maxPollAttempts ?? DEFAULT_MAX_POLL_ATTEMPTS;

  // Step 1: Upload audio to S3
  const s3Key = await uploadAudioToS3(audioPath, bucket);

  // Step 2: Start transcription job
  const jobName = `german-trainer-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const transcribeClient = createTranscribeClient();

  await transcribeClient.send(
    new StartTranscriptionJobCommand({
      TranscriptionJobName: jobName,
      LanguageCode: languageCode as LanguageCode,
      MediaFormat: getMediaFormat(audioPath) as MediaFormat,
      Media: {
        MediaFileUri: `s3://${bucket}/${s3Key}`,
      },
      Settings: {
        ShowAlternatives: false,
      },
    })
  );

  // Step 3: Poll for completion
  const completedJob = await pollTranscriptionJob(
    transcribeClient,
    jobName,
    pollIntervalMs,
    maxPollAttempts
  );

  // Step 4: Fetch and parse results
  const transcriptUri = completedJob.Transcript?.TranscriptFileUri;
  if (!transcriptUri) {
    throw new Error("Transcription job completed but no transcript URI was returned.");
  }

  const rawResult = await fetchTranscriptResults(transcriptUri);
  return parseTranscribeResults(rawResult);
}

// --- Transcript File Parsing ---

/**
 * Parses a plain-text transcript file into segments.
 *
 * Each non-empty line becomes a segment. Since no timestamps are available
 * from a plain text file, timestamps are estimated based on word count
 * (assuming ~150 words per minute average speaking rate).
 *
 * @param filePath - Path to the transcript text file
 * @returns Parsed transcription result with estimated timestamps
 */
export async function parseTranscriptFile(filePath: string): Promise<TranscriptionResult> {
  const content = await readFile(filePath, "utf-8");
  const lines = content
    .split(/\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return { segments: [] };
  }

  const segments: TranscriptionSegment[] = [];
  // Estimate ~150 words per minute = 2.5 words per second = 0.4s per word
  const secondsPerWord = 0.4;
  let currentTime = 0;

  for (const line of lines) {
    const wordTexts = line.split(/\s+/).filter((w) => w.length > 0);
    const segmentStartTime = currentTime;

    const words: TranscribeWord[] = wordTexts.map((word) => {
      const startTime = currentTime;
      const endTime = currentTime + secondsPerWord;
      currentTime = endTime;
      return { word, startTime, endTime };
    });

    // Add a small pause between segments
    const segmentEndTime = currentTime;
    currentTime += 0.5;

    segments.push({
      germanText: line,
      words,
      startTime: segmentStartTime,
      endTime: segmentEndTime,
    });
  }

  return { segments };
}

// --- Internal Helpers ---

/**
 * Uploads an audio file to S3 for transcription.
 */
async function uploadAudioToS3(audioPath: string, bucket: string): Promise<string> {
  const s3Client = createS3Client();
  const fileName = basename(audioPath);
  const s3Key = `transcribe-input/${Date.now()}-${fileName}`;

  const fileContent = await readFile(audioPath);

  await s3Client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: s3Key,
      Body: fileContent,
      ContentType: getContentType(audioPath),
    })
  );

  return s3Key;
}

/**
 * Polls the transcription job until it completes or fails.
 */
async function pollTranscriptionJob(
  client: TranscribeClient,
  jobName: string,
  pollIntervalMs: number,
  maxAttempts: number
): Promise<TranscriptionJob> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const response = await client.send(
      new GetTranscriptionJobCommand({ TranscriptionJobName: jobName })
    );

    const job = response.TranscriptionJob;
    if (!job) {
      throw new Error(`Transcription job "${jobName}" not found.`);
    }

    const status = job.TranscriptionJobStatus;

    if (status === TranscriptionJobStatus.COMPLETED) {
      return job;
    }

    if (status === TranscriptionJobStatus.FAILED) {
      const reason = job.FailureReason ?? "Unknown error";
      throw new Error(`Transcription job failed: ${reason}`);
    }

    // Wait before next poll
    await sleep(pollIntervalMs);
  }

  throw new Error(
    `Transcription job "${jobName}" timed out after ${maxAttempts} polling attempts.`
  );
}

/**
 * Fetches the transcript JSON results from the output URI.
 */
async function fetchTranscriptResults(uri: string): Promise<TranscribeRawResult> {
  const response = await fetch(uri);
  if (!response.ok) {
    throw new Error(`Failed to fetch transcript results: HTTP ${response.status}`);
  }
  return (await response.json()) as TranscribeRawResult;
}

/**
 * Parses the raw Amazon Transcribe JSON output into structured segments.
 *
 * Groups words into segments based on punctuation or time gaps.
 */
export function parseTranscribeResults(raw: TranscribeRawResult): TranscriptionResult {
  const items = raw.results?.items ?? [];

  if (items.length === 0) {
    return { segments: [] };
  }

  const segments: TranscriptionSegment[] = [];
  let currentWords: TranscribeWord[] = [];
  let currentText: string[] = [];
  let lastEndTime = 0;

  for (const item of items) {
    if (item.type === "punctuation") {
      // Append punctuation to the last word's text
      if (currentText.length > 0) {
        currentText[currentText.length - 1] += item.alternatives?.[0]?.content ?? "";
      }

      // Sentence-ending punctuation triggers a new segment
      const punct = item.alternatives?.[0]?.content ?? "";
      if (isSentenceEndingPunctuation(punct)) {
        if (currentWords.length > 0) {
          segments.push(buildSegment(currentText, currentWords));
          currentWords = [];
          currentText = [];
        }
      }
      continue;
    }

    // Pronunciation item (word)
    const startTime = parseFloat(item.start_time ?? "0");
    const endTime = parseFloat(item.end_time ?? "0");
    const wordContent = item.alternatives?.[0]?.content ?? "";

    // Check for time gap that indicates a new segment
    if (currentWords.length > 0 && startTime - lastEndTime > SEGMENT_GAP_THRESHOLD_S) {
      segments.push(buildSegment(currentText, currentWords));
      currentWords = [];
      currentText = [];
    }

    currentWords.push({ word: wordContent, startTime, endTime });
    currentText.push(wordContent);
    lastEndTime = endTime;
  }

  // Flush remaining words as a final segment
  if (currentWords.length > 0) {
    segments.push(buildSegment(currentText, currentWords));
  }

  return { segments };
}

/**
 * Builds a TranscriptionSegment from accumulated words and text.
 */
function buildSegment(textParts: string[], words: TranscribeWord[]): TranscriptionSegment {
  return {
    germanText: textParts.join(" "),
    words: [...words],
    startTime: words[0].startTime,
    endTime: words[words.length - 1].endTime,
  };
}

/**
 * Checks if a punctuation character ends a sentence.
 */
function isSentenceEndingPunctuation(punct: string): boolean {
  return [".", "!", "?"].includes(punct);
}

/**
 * Determines the media format from the file extension.
 */
function getMediaFormat(filePath: string): string {
  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  const formatMap: Record<string, string> = {
    mp3: "mp3",
    mp4: "mp4",
    wav: "wav",
    ogg: "ogg",
    flac: "flac",
    webm: "webm",
  };
  return formatMap[ext] ?? "mp3";
}

/**
 * Determines the content type from the file extension.
 */
function getContentType(filePath: string): string {
  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  const typeMap: Record<string, string> = {
    mp3: "audio/mpeg",
    mp4: "video/mp4",
    wav: "audio/wav",
    ogg: "audio/ogg",
    flac: "audio/flac",
    webm: "audio/webm",
  };
  return typeMap[ext] ?? "audio/mpeg";
}

/**
 * Sleeps for the specified number of milliseconds.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// --- Raw Transcribe Result Types ---

export interface TranscribeRawItem {
  type: "pronunciation" | "punctuation";
  start_time?: string;
  end_time?: string;
  alternatives?: Array<{ content: string; confidence?: string }>;
}

export interface TranscribeRawResult {
  results?: {
    transcripts?: Array<{ transcript: string }>;
    items?: TranscribeRawItem[];
  };
}
