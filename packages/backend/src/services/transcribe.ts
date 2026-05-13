/**
 * Transcribe service — converts audio recordings to text using Amazon Transcribe.
 * Full implementation in Task 4.1.
 */

export interface TranscriptionResult {
  /** The transcribed text from the learner's recording */
  transcribedText: string;
  /** Confidence score from Transcribe (0-1) */
  confidence: number;
}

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
  // Stub implementation — will be replaced in Task 4.1
  throw new Error(
    `transcribeAudio not yet implemented. bucket=${bucket}, key=${key}`,
  );
}
