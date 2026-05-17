import { api } from './api';

// --- Interfaces ---

export interface TranslationResult {
  translation: string;
  partOfSpeech?: string;
  ipa?: string;
  exampleUsage?: string;
}

export interface TTSResult {
  audioUrl: string;
}

// --- API Methods ---

/**
 * Translate a German word or phrase to English.
 * Uses Bedrock (Claude) for context-aware translation with optional part of speech and example usage.
 */
export async function translate(text: string): Promise<TranslationResult> {
  return api.post<TranslationResult>('/translate', { text });
}

/**
 * Generate text-to-speech audio for a German word or phrase.
 * Returns a presigned S3 URL for audio playback.
 */
export async function getTTS(text: string): Promise<TTSResult> {
  return api.post<TTSResult>('/tts', { text });
}
