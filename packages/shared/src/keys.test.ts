import { describe, it, expect } from 'vitest';
import {
  META_SK,
  CONTENT_PK_PREFIX,
  SEGMENT_SK_PREFIX,
  contentPk,
  contentIdFromPk,
  segmentSk,
  segmentIndexFromSk,
  EXERCISE_PK_PREFIX,
  exercisePk,
  exerciseIdFromPk,
  userPk,
  SCORE_SK_PREFIX,
  contentScoresSkPrefix,
  sessionScoreSk,
  sessionIdFromScoreSk,
  SUMMARY_SK_PREFIX,
  CUMULATIVE_SUMMARY_SK,
  WEEKLY_SUMMARY_SK_PREFIX,
  weeklySummarySk,
  activitySummarySk,
  activitySkPrefix,
  activitySk,
  userStateSk,
  sessionPk,
  analysisJobSk,
  GRAMMAR_REVIEW_SK,
  PRACTICE_DRILLS_SK,
  lessonPk,
  drillScorePk,
  TRANSLATION_SK,
  translationPk,
} from './keys';
import {
  segmentAudioKey,
  contentAudioKey,
  coverImageKey,
  videoKey,
  sceneImageKey,
  contentThumbnailKey,
  contentMediaKey,
  recordingKey,
  transcriptKey,
} from './model/media';
import { SEGMENT_SCORE_ATTRIBUTE_PREFIX, segmentScoreAttribute } from './model/session';

describe('content table keys', () => {
  it('pins content and segment keys', () => {
    expect(META_SK).toBe('META');
    expect(CONTENT_PK_PREFIX).toBe('CONTENT#');
    expect(SEGMENT_SK_PREFIX).toBe('SEG#');
    expect(contentPk('x')).toBe('CONTENT#x');
    expect(segmentSk(3)).toBe('SEG#3');
    expect(segmentSk('0007')).toBe('SEG#0007');
  });

  it('parses content and segment keys back', () => {
    expect(contentIdFromPk('CONTENT#lesson-1')).toBe('lesson-1');
    expect(contentIdFromPk('lesson-1')).toBe('lesson-1');
    expect(segmentIndexFromSk('SEG#12')).toBe(12);
    expect(segmentIndexFromSk('SEG#0004')).toBe(4);
  });
});

describe('exercises table keys', () => {
  it('pins exercise keys', () => {
    expect(EXERCISE_PK_PREFIX).toBe('EXERCISE#');
    expect(exercisePk('e1')).toBe('EXERCISE#e1');
    expect(exerciseIdFromPk('EXERCISE#e1')).toBe('e1');
  });
});

describe('scores table keys', () => {
  it('pins user and session score keys', () => {
    expect(userPk('papa')).toBe('USER#papa');
    expect(SCORE_SK_PREFIX).toBe('SCORE#');
    expect(contentScoresSkPrefix('c1')).toBe('SCORE#CONTENT#c1#SESSION#');
    expect(sessionScoreSk('c1', 's1')).toBe('SCORE#CONTENT#c1#SESSION#s1');
    expect(sessionIdFromScoreSk('SCORE#CONTENT#c1#SESSION#s1')).toBe('s1');
  });

  it('pins summary keys', () => {
    expect(SUMMARY_SK_PREFIX).toBe('SUMMARY#');
    expect(CUMULATIVE_SUMMARY_SK).toBe('SUMMARY#CUMULATIVE');
    expect(WEEKLY_SUMMARY_SK_PREFIX).toBe('SUMMARY#WEEKLY#');
    expect(weeklySummarySk('2026-W49')).toBe('SUMMARY#WEEKLY#2026-W49');
    expect(activitySummarySk('speaking')).toBe('SUMMARY#speaking');
  });

  it('pins activity and user state keys', () => {
    expect(activitySkPrefix('exam')).toBe('ACTIVITY#exam#');
    expect(activitySk('exam', '2026-12-08T00:00:00.000Z')).toBe('ACTIVITY#exam#2026-12-08T00:00:00.000Z');
    expect(userStateSk('streak')).toBe('STATE#streak');
  });

  it('pins session keys', () => {
    expect(sessionPk('s1')).toBe('SESSION#s1');
    expect(analysisJobSk('job-1')).toBe('JOB#job-1');
    expect(SEGMENT_SCORE_ATTRIBUTE_PREFIX).toBe('score_seg');
    expect(segmentScoreAttribute(2)).toBe('score_seg2');
  });
});

describe('drills and translations table keys', () => {
  it('pins lesson and drill keys', () => {
    expect(lessonPk('c1')).toBe('LESSON#c1');
    expect(GRAMMAR_REVIEW_SK).toBe('GRAMMAR#v2');
    expect(PRACTICE_DRILLS_SK).toBe('DRILLS');
    expect(drillScorePk('papa', 'c1')).toBe('DRILL_SCORE#papa#c1');
  });

  it('pins the translation keys', () => {
    expect(TRANSLATION_SK).toBe('TRANSLATION');
    expect(translationPk('  Guten Morgen ')).toBe('guten morgen');
  });
});

describe('media keys', () => {
  it('pins media bucket keys', () => {
    expect(segmentAudioKey('c1', 0)).toBe('content/c1/seg-0.mp3');
    expect(contentAudioKey('c1')).toBe('content/c1/audio.mp3');
    expect(coverImageKey('c1')).toBe('covers/c1.jpg');
    expect(videoKey('c1')).toBe('video/c1.mp4');
    expect(sceneImageKey('c1', 5)).toBe('scenes/c1/seg-5.jpg');
    expect(contentThumbnailKey('c1')).toBe('content/c1.jpg');
    expect(contentMediaKey('c1', '.mp4')).toBe('content/c1.mp4');
  });

  it('pins recordings bucket keys', () => {
    expect(recordingKey('s1', 3)).toBe('recordings/s1/seg-3.webm');
    expect(transcriptKey('job-1')).toBe('transcriptions/job-1.json');
  });
});
