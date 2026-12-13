export const META_SK = 'META';

export const CONTENT_PK_PREFIX = 'CONTENT#';
export const SEGMENT_SK_PREFIX = 'SEG#';

export function contentPk(contentId: string): string {
  return `${CONTENT_PK_PREFIX}${contentId}`;
}

export function contentIdFromPk(pk: string): string {
  return pk.startsWith(CONTENT_PK_PREFIX) ? pk.slice(CONTENT_PK_PREFIX.length) : pk;
}

export function segmentSk(segmentIndex: number | string): string {
  return `${SEGMENT_SK_PREFIX}${segmentIndex}`;
}

export function segmentIndexFromSk(sk: string): number {
  return parseInt(sk.replace(SEGMENT_SK_PREFIX, ''), 10);
}

export const EXERCISE_PK_PREFIX = 'EXERCISE#';

export function exercisePk(exerciseId: string): string {
  return `${EXERCISE_PK_PREFIX}${exerciseId}`;
}

export function exerciseIdFromPk(pk: string): string {
  return pk.startsWith(EXERCISE_PK_PREFIX) ? pk.slice(EXERCISE_PK_PREFIX.length) : pk;
}

export function userPk(userId: string): string {
  return `USER#${userId}`;
}

export const SCORE_SK_PREFIX = 'SCORE#';

export function contentScoresSkPrefix(contentId: string): string {
  return `${SCORE_SK_PREFIX}CONTENT#${contentId}#SESSION#`;
}

export function sessionScoreSk(contentId: string, sessionId: string): string {
  return `${contentScoresSkPrefix(contentId)}${sessionId}`;
}

export function sessionIdFromScoreSk(sk: string): string {
  return sk.split('#')[4] ?? '';
}

export const SUMMARY_SK_PREFIX = 'SUMMARY#';
export const CUMULATIVE_SUMMARY_SK = `${SUMMARY_SK_PREFIX}CUMULATIVE`;
export const WEEKLY_SUMMARY_SK_PREFIX = `${SUMMARY_SK_PREFIX}WEEKLY#`;

export function weeklySummarySk(yearWeek: string): string {
  return `${WEEKLY_SUMMARY_SK_PREFIX}${yearWeek}`;
}

export function activitySummarySk(activityType: string): string {
  return `${SUMMARY_SK_PREFIX}${activityType}`;
}

export function activitySkPrefix(activityType: string): string {
  return `ACTIVITY#${activityType}#`;
}

export function activitySk(activityType: string, timestamp: string): string {
  return `${activitySkPrefix(activityType)}${timestamp}`;
}

export function userStateSk(stateType: string): string {
  return `STATE#${stateType}`;
}

export function sessionPk(sessionId: string): string {
  return `SESSION#${sessionId}`;
}

export function analysisJobSk(jobName: string): string {
  return `JOB#${jobName}`;
}

export const GRAMMAR_REVIEW_SK = 'GRAMMAR#v2';
export const PRACTICE_DRILLS_SK = 'DRILLS';

export function lessonPk(contentId: string): string {
  return `LESSON#${contentId}`;
}

export function drillScorePk(userId: string, contentId: string): string {
  return `DRILL_SCORE#${userId}#${contentId}`;
}

export const TRANSLATION_SK = 'TRANSLATION';

export function translationPk(text: string): string {
  return text.toLowerCase().trim();
}
