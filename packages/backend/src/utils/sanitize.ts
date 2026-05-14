/**
 * Input sanitization utility — strips control characters and limits string length.
 */

/** Default max string length for user input */
const DEFAULT_MAX_LENGTH = 10_000;

/**
 * Sanitize a string by stripping control characters (except newline/tab) and limiting length.
 */
export function sanitizeInput(input: string, maxLength = DEFAULT_MAX_LENGTH): string {
  // Strip control chars except \n (0x0A) and \t (0x09)
  // eslint-disable-next-line no-control-regex
  const cleaned = input.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
  return cleaned.slice(0, maxLength);
}
