/**
 * CORS helper — reads allowed origin from ALLOWED_ORIGIN env var.
 * Defaults to '*' for local dev.
 */

const allowedOrigin = process.env.ALLOWED_ORIGIN || "*";

export function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  };
}
