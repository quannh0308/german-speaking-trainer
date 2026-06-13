/**
 * Stable user identity resolution.
 *
 * User-owned DynamoDB rows are keyed by this value (USER#{id}, DRILL_SCORE#{id}#...,
 * and the `userId` attribute on SESSION rows). We key on the Cognito **username**
 * rather than the `sub` because `sub` is regenerated whenever the user pool is
 * recreated (e.g. on AWS account rotation), which orphans every existing row.
 * The username (papa/mama/nami/sumo) is stable across pool recreations as long
 * as users are recreated with the same username.
 *
 * Falls back to `sub`, then to "default-user", to preserve behaviour for any
 * caller/token that lacks the username claim.
 */
export function getUserId(event: {
  requestContext?: { authorizer?: unknown };
}): string {
  const authorizer = event.requestContext?.authorizer as
    | { claims?: Record<string, unknown> }
    | null
    | undefined;
  const claims = authorizer?.claims ?? {};
  const username = claims["cognito:username"] ?? claims["username"];
  if (typeof username === "string" && username.length > 0) return username;
  const sub = claims["sub"];
  if (typeof sub === "string" && sub.length > 0) return sub;
  return "default-user";
}
