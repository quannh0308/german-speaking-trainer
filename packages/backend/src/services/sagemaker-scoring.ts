/**
 * SageMaker scoring service — invokes the phoneme scoring endpoint.
 */

import {
  SageMakerRuntimeClient,
  InvokeEndpointCommand,
} from "@aws-sdk/client-sagemaker-runtime";

const client = new SageMakerRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

const ENDPOINT_NAME = process.env.SCORING_ENDPOINT_NAME || "";

export interface PhonemeScore {
  phoneme: string;
  score: number;
  status?: "ok" | "length" | "close" | "wrong" | "missing";
  heard?: string;
}

export interface WordPhonemeScore {
  word: string;
  wordScore: number;
  spoken?: string;
  feedback?: string;
  expectedIpa?: string;
  heardIpa?: string;
  phonemes: PhonemeScore[];
}

export interface SageMakerScoringResult {
  transcribedText: string;
  overallScore: number;
  words: WordPhonemeScore[];
}

/**
 * Invoke SageMaker endpoint for phoneme-level pronunciation scoring.
 */
export async function scorePronunciation(
  bucket: string,
  audioKey: string,
  expectedText: string,
  language: string = "de",
): Promise<SageMakerScoringResult> {
  if (!ENDPOINT_NAME) {
    throw new Error("SCORING_ENDPOINT_NAME not configured");
  }

  const payload = JSON.stringify({
    audio_s3_bucket: bucket,
    audio_s3_key: audioKey,
    expected_text: expectedText,
    language,
  });

  const command = new InvokeEndpointCommand({
    EndpointName: ENDPOINT_NAME,
    ContentType: "application/json",
    Body: new TextEncoder().encode(payload),
  });

  // 15s timeout — if SageMaker is cold starting, fall back to Transcribe
  const abortController = new AbortController();
  const timeout = setTimeout(() => abortController.abort(), 15000);

  try {
    const response = await client.send(command, { abortSignal: abortController.signal });
    clearTimeout(timeout);
    const responseBody = new TextDecoder().decode(response.Body as Uint8Array);
    const result = JSON.parse(responseBody) as SageMakerScoringResult;

    if ((result as any).error) {
      throw new Error(`SageMaker scoring error: ${(result as any).error}`);
    }

    return result;
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }
}
