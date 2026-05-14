import { api } from './api';

// --- Types ---

/** Per-word pronunciation feedback from the speech analyzer. */
export interface WordFeedback {
  /** The expected German word */
  expected: string;
  /** What the learner actually said (transcribed) */
  spoken: string;
  /** Score for this word: 1.0 = correct, 0.5 = partial, 0.0 = incorrect */
  score: number;
  /** Optional feedback hint for the learner */
  feedback?: string;
}

/** Full analysis result returned after speech analysis completes. */
export interface RecordingAnalysisResult {
  /** Which segment was analyzed */
  segmentIndex: number;
  /** Achieved score for this segment */
  score: number;
  /** Maximum possible score for this segment */
  maxScore: number;
  /** Per-word pronunciation feedback */
  wordScores: WordFeedback[];
  /** Optional overall feedback message */
  overallFeedback?: string;
}

/** Progress state during the recording submission flow. */
export type RecordingFlowStep =
  | 'getting-upload-url'
  | 'uploading'
  | 'analyzing'
  | 'complete'
  | 'error';

/** Progress callback payload. */
export interface RecordingFlowProgress {
  step: RecordingFlowStep;
  /** Upload progress percentage (0–100), only meaningful during 'uploading' step */
  uploadPercent?: number;
}

/** Options for the recording submission flow. */
export interface SubmitRecordingOptions {
  /** The active session ID */
  sessionId: string;
  /** Index of the segment that was recorded */
  segmentIndex: number;
  /** The recorded audio Blob from the useRecorder hook */
  audioBlob: Blob;
  /** The expected German text for this segment (used by the analyzer) */
  expectedText: string;
  /** Optional progress callback invoked at each step */
  onProgress?: (progress: RecordingFlowProgress) => void;
}

/** Error thrown when a specific step in the recording flow fails. */
export class RecordingFlowError extends Error {
  /** Which step failed */
  readonly step: RecordingFlowStep;
  /** Original error that caused the failure */
  readonly cause?: unknown;

  constructor(step: RecordingFlowStep, message: string, cause?: unknown) {
    super(message);
    this.name = 'RecordingFlowError';
    this.step = step;
    this.cause = cause;
  }
}

// --- Internal helpers ---

interface PresignedUrlResponse {
  uploadUrl: string;
  key: string;
  expiresIn: number;
}

/**
 * Step 1: Request a presigned S3 upload URL from the backend.
 */
async function getPresignedUrl(
  sessionId: string,
  segmentIndex: number,
  contentType: string,
): Promise<PresignedUrlResponse> {
  return api.post<PresignedUrlResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/recordings`,
    { segmentIndex, contentType },
  );
}

/**
 * Step 2: Upload the audio Blob to S3 using the presigned URL.
 * Uses XMLHttpRequest for upload progress tracking.
 */
function uploadToS3(
  uploadUrl: string,
  blob: Blob,
  onProgress?: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', blob.type || 'audio/webm');

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && onProgress) {
        const percent = Math.round((event.loaded / event.total) * 100);
        onProgress(percent);
      }
    });

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`S3 upload failed: ${xhr.status} ${xhr.statusText}`));
      }
    });

    xhr.addEventListener('error', () => {
      reject(new Error('Network error during S3 upload'));
    });

    xhr.addEventListener('timeout', () => {
      reject(new Error('S3 upload timed out'));
    });

    xhr.send(blob);
  });
}

interface AnalyzeStartResponse {
  jobId: string;
  status: string;
}

interface AnalyzeStatusResponse {
  jobId: string;
  status: string;
  segmentIndex?: number;
  transcribedText?: string;
  score?: number;
  maxScore?: number;
  wordScores?: WordFeedback[];
  error?: string;
}

/**
 * Step 3: Start async analysis and poll for completion.
 * Polls every 2s, max 30 attempts (60s timeout).
 */
async function triggerAnalysis(
  sessionId: string,
  segmentIndex: number,
  expectedText: string,
): Promise<RecordingAnalysisResult> {
  // Start the async job
  const startResponse = await api.post<AnalyzeStartResponse>(
    `/sessions/${encodeURIComponent(sessionId)}/analyze`,
    { segmentIndex, expectedText },
  );

  const { jobId } = startResponse;
  const maxAttempts = 30;
  const pollInterval = 2000;

  // Poll for completion
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    await sleep(pollInterval);

    const status = await api.get<AnalyzeStatusResponse>(
      `/sessions/${encodeURIComponent(sessionId)}/analyze/${encodeURIComponent(jobId)}`,
    );

    if (status.status === 'COMPLETED') {
      return {
        segmentIndex: status.segmentIndex!,
        score: status.score!,
        maxScore: status.maxScore!,
        wordScores: status.wordScores!,
      };
    }

    if (status.status === 'FAILED') {
      throw new Error(`Analysis failed: ${status.error ?? 'Unknown error'}`);
    }
  }

  throw new Error('Analysis timed out after 60 seconds');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// --- Public API ---

/**
 * Orchestrates the full recording submission flow:
 * 1. Get a presigned S3 upload URL from the session API
 * 2. Upload the audio Blob to S3 (with progress tracking)
 * 3. Call the analyze endpoint to trigger speech analysis
 * 4. Return the analysis result with segment score and word-level feedback
 *
 * @throws {RecordingFlowError} with the failing step if any stage fails
 */
export async function submitRecording(
  options: SubmitRecordingOptions,
): Promise<RecordingAnalysisResult> {
  const { sessionId, segmentIndex, audioBlob, expectedText, onProgress } = options;
  const contentType = audioBlob.type || 'audio/webm';

  // Step 1: Get presigned upload URL
  onProgress?.({ step: 'getting-upload-url' });

  let uploadUrl: string;
  try {
    const response = await getPresignedUrl(sessionId, segmentIndex, contentType);
    uploadUrl = response.uploadUrl;
  } catch (err) {
    throw new RecordingFlowError(
      'getting-upload-url',
      'Failed to get upload URL from the server. Please check your connection and try again.',
      err,
    );
  }

  // Step 2: Upload audio to S3
  onProgress?.({ step: 'uploading', uploadPercent: 0 });

  try {
    await uploadToS3(uploadUrl, audioBlob, (percent) => {
      onProgress?.({ step: 'uploading', uploadPercent: percent });
    });
  } catch (err) {
    throw new RecordingFlowError(
      'uploading',
      'Failed to upload recording. Please check your connection and try again.',
      err,
    );
  }

  // Step 3: Trigger analysis
  onProgress?.({ step: 'analyzing' });

  let result: RecordingAnalysisResult;
  try {
    result = await triggerAnalysis(sessionId, segmentIndex, expectedText);
  } catch (err) {
    throw new RecordingFlowError(
      'analyzing',
      'Speech analysis failed. Please try recording again.',
      err,
    );
  }

  // Done
  onProgress?.({ step: 'complete' });

  return result;
}
