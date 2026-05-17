/**
 * Translation cache service — checks DynamoDB for cached translations
 * before calling Bedrock, and stores new translations for reuse.
 */

import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { docClient } from "../utils/dynamodb.js";
import { getEnv } from "../utils/env.js";

export interface TranslationResult {
  /** The original German text */
  text: string;
  /** English translation */
  translation: string;
  /** Part of speech (noun, verb, adjective, etc.) */
  partOfSpeech?: string;
  /** IPA pronunciation */
  ipa?: string;
  /** Example usage in a sentence */
  exampleUsage?: string;
}

/** TTL duration: 30 days in seconds */
const TTL_SECONDS = 30 * 24 * 60 * 60;

/**
 * Normalize text for use as a cache key.
 * Lowercases and trims whitespace.
 */
function normalizeText(text: string): string {
  return text.toLowerCase().trim();
}

/**
 * Look up a cached translation by normalized text.
 * Returns null if no cached entry exists.
 */
export async function getCachedTranslation(
  text: string,
): Promise<TranslationResult | null> {
  const tableName = getEnv().TRANSLATIONS_TABLE_NAME;
  const pk = normalizeText(text);

  const result = await docClient.send(
    new GetCommand({
      TableName: tableName,
      Key: {
        pk: pk,
        sk: "TRANSLATION",
      },
    }),
  );

  if (!result.Item) {
    return null;
  }

  return {
    text: result.Item.text as string,
    translation: result.Item.translation as string,
    ...(result.Item.partOfSpeech && {
      partOfSpeech: result.Item.partOfSpeech as string,
    }),
    ...(result.Item.ipa && {
      ipa: result.Item.ipa as string,
    }),
    ...(result.Item.exampleUsage && {
      exampleUsage: result.Item.exampleUsage as string,
    }),
  };
}

/**
 * Store a translation result in the DynamoDB cache.
 */
export async function cacheTranslation(
  text: string,
  result: TranslationResult,
): Promise<void> {
  const tableName = getEnv().TRANSLATIONS_TABLE_NAME;
  const pk = normalizeText(text);
  const now = new Date().toISOString();
  const ttl = Math.floor(Date.now() / 1000) + TTL_SECONDS;

  await docClient.send(
    new PutCommand({
      TableName: tableName,
      Item: {
        pk: pk,
        sk: "TRANSLATION",
        text: result.text,
        translation: result.translation,
        partOfSpeech: result.partOfSpeech,
        ipa: result.ipa,
        exampleUsage: result.exampleUsage,
        createdAt: now,
        ttl,
      },
    }),
  );
}
