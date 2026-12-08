/**
 * Transcribe service — converts audio recordings to text using Amazon Transcribe.
 */

import {
  TranscribeClient,
  StartTranscriptionJobCommand,
  GetTranscriptionJobCommand,
} from "@aws-sdk/client-transcribe";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { s3Client } from "../utils/s3.js";
import { transcriptKey } from "@german-trainer/shared";

const transcribeClient = new TranscribeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

export interface TranscriptionResult {
  /** The transcribed text from the learner's recording */
  transcribedText: string;
  /** Confidence score from Transcribe (0-1) */
  confidence: number;
  /** Per-word confidence and timing */
  words: Array<{ word: string; confidence: number; startTime: number; endTime: number }>;
}

/** Maximum total polling time in milliseconds (~25s to stay under API Gateway 29s limit) */
const MAX_POLL_TIME_MS = 25_000;
/** Initial polling delay in milliseconds */
const INITIAL_DELAY_MS = 500;
/** Maximum polling delay in milliseconds */
const MAX_DELAY_MS = 2_000;

/**
 * Transcribe an audio recording from S3 to text.
 *
 * @param bucket - S3 bucket containing the recording
 * @param key - S3 object key for the recording (e.g., recordings/{sessionId}/seg-{n}.webm)
 * @returns Transcription result with text and confidence
 */
export async function transcribeAudio(
  bucket: string,
  key: string,
): Promise<TranscriptionResult> {
  const jobName = generateJobName();
  const mediaUri = `s3://${bucket}/${key}`;

  // Start the transcription job
  await transcribeClient.send(
    new StartTranscriptionJobCommand({
      TranscriptionJobName: jobName,
      LanguageCode: "de-DE",
      MediaFormat: "webm",
      Media: {
        MediaFileUri: mediaUri,
      },
      OutputBucketName: bucket,
      OutputKey: transcriptKey(jobName),
    }),
  );

  // Poll for job completion with exponential backoff
  const transcriptUri = await pollForCompletion(jobName);

  // Fetch and parse the transcript JSON from S3
  const result = await fetchTranscript(transcriptUri);

  return result;
}

/**
 * Generate a unique job name using timestamp and random suffix.
 */
function generateJobName(): string {
  const timestamp = Date.now();
  const suffix = Math.random().toString(36).substring(2, 8);
  return `german-trainer-${timestamp}-${suffix}`;
}

/**
 * Poll the transcription job until it completes or fails.
 * Uses exponential backoff starting at 1s, capped at 5s, with ~60s total timeout.
 *
 * @returns The TranscriptFileUri pointing to the result JSON in S3
 */
async function pollForCompletion(jobName: string): Promise<string> {
  let elapsed = 0;
  let delay = INITIAL_DELAY_MS;

  while (elapsed < MAX_POLL_TIME_MS) {
    await sleep(delay);
    elapsed += delay;

    const response = await transcribeClient.send(
      new GetTranscriptionJobCommand({
        TranscriptionJobName: jobName,
      }),
    );

    const job = response.TranscriptionJob;
    if (!job) {
      throw new Error(`Transcription job "${jobName}" not found.`);
    }

    const status = job.TranscriptionJobStatus;

    if (status === "COMPLETED") {
      const transcriptUri = job.Transcript?.TranscriptFileUri;
      if (!transcriptUri) {
        throw new Error(
          `Transcription job "${jobName}" completed but no TranscriptFileUri found.`,
        );
      }
      return transcriptUri;
    }

    if (status === "FAILED") {
      const reason = job.FailureReason ?? "Unknown reason";
      throw new Error(
        `Transcription job "${jobName}" failed: ${reason}`,
      );
    }

    // Exponential backoff capped at MAX_DELAY_MS
    delay = Math.min(delay * 2, MAX_DELAY_MS);
  }

  throw new Error(
    `Transcription job "${jobName}" timed out after ${MAX_POLL_TIME_MS}ms.`,
  );
}

/**
 * Fetch the transcript JSON from S3 using the TranscriptFileUri.
 *
 * The URI is in the format:
 *   https://s3.<region>.amazonaws.com/<bucket>/<key>
 * We parse out the bucket and key to use the S3 SDK directly.
 */
async function fetchTranscript(
  transcriptUri: string,
): Promise<TranscriptionResult> {
  const { bucket, key } = parseS3Uri(transcriptUri);

  const response = await s3Client.send(
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
  );

  if (!response.Body) {
    throw new Error("Empty response body when fetching transcript.");
  }

  const bodyString = await response.Body.transformToString("utf-8");
  const transcriptJson = JSON.parse(bodyString) as TranscribeOutput;

  // Extract the full transcript text
  const transcripts = transcriptJson.results?.transcripts;
  if (!transcripts || transcripts.length === 0) {
    return { transcribedText: "", confidence: 0, words: [] };
  }

  const transcribedText = transcripts
    .map((t) => t.transcript)
    .join(" ")
    .trim();

  // Extract per-word confidence and timing
  const items = transcriptJson.results?.items ?? [];
  const pronunciationItems = items.filter(
    (item) => item.type === "pronunciation" && item.alternatives?.length,
  );

  const words = pronunciationItems.map((item) => {
    const alt = item.alternatives?.[0];
    return {
      word: alt?.content ?? "",
      confidence: alt?.confidence ? parseFloat(alt.confidence) : 0,
      startTime: item.start_time ? parseFloat(item.start_time) : 0,
      endTime: item.end_time ? parseFloat(item.end_time) : 0,
    };
  });

  let confidence = 0;
  if (words.length > 0) {
    confidence = words.reduce((sum, w) => sum + w.confidence, 0) / words.length;
  }

  return { transcribedText, confidence, words };
}

/**
 * Parse an S3 URI (either s3:// or https:// format) into bucket and key.
 */
function parseS3Uri(uri: string): { bucket: string; key: string } {
  // Handle s3:// protocol
  if (uri.startsWith("s3://")) {
    const withoutProtocol = uri.slice(5);
    const slashIndex = withoutProtocol.indexOf("/");
    if (slashIndex === -1) {
      throw new Error(`Invalid S3 URI (no key): ${uri}`);
    }
    return {
      bucket: withoutProtocol.substring(0, slashIndex),
      key: withoutProtocol.substring(slashIndex + 1),
    };
  }

  // Handle https://s3.<region>.amazonaws.com/<bucket>/<key>
  // or https://<bucket>.s3.<region>.amazonaws.com/<key>
  try {
    const url = new URL(uri);
    const hostname = url.hostname;

    // Path-style: https://s3.<region>.amazonaws.com/<bucket>/<key>
    if (hostname.startsWith("s3.") || hostname === "s3.amazonaws.com") {
      const pathParts = url.pathname.slice(1).split("/");
      const bucket = pathParts[0];
      const key = pathParts.slice(1).join("/");
      return { bucket, key };
    }

    // Virtual-hosted style: https://<bucket>.s3.<region>.amazonaws.com/<key>
    const bucketMatch = hostname.match(/^(.+?)\.s3[.-]/);
    if (bucketMatch) {
      return {
        bucket: bucketMatch[1],
        key: url.pathname.slice(1),
      };
    }

    throw new Error(`Unrecognized S3 URL format: ${uri}`);
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("Unrecognized")) {
      throw err;
    }
    throw new Error(`Failed to parse S3 URI: ${uri}`);
  }
}

/** Transcribe output JSON structure (partial) */
interface TranscribeOutput {
  results?: {
    transcripts?: Array<{ transcript: string }>;
    items?: Array<{
      type: string;
      start_time?: string;
      end_time?: string;
      alternatives?: Array<{
        confidence?: string;
        content?: string;
      }>;
    }>;
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
