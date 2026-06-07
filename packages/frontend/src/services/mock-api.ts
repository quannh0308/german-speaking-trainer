import type { ContentFilters, ContentListResponse, ContentDetail } from './content-api';
import type { ScoresSummary, ContentScores, WeeklyScoresResponse } from './scores-api';
import type { Session, AnalysisResult } from './session-api';
import type { Exercise, ExerciseSet, ExerciseAnswer, ExerciseSubmitResult } from './exercises-api';
import type { TranslationResult, TTSResult } from './translate-api';
import { listContent as localListContent, getContent as localGetContent } from './local-data';

// --- Mock Auth ---

export interface MockUser {
  userId: string;
  username: string;
}

const MOCK_USER: MockUser = { userId: 'local-dev-user', username: 'dev@local' };

export function getMockUser(): MockUser {
  return MOCK_USER;
}

export function isAuthenticated(): boolean {
  return true;
}

// --- Mock Content API ---

export async function listContent(filters?: ContentFilters): Promise<ContentListResponse> {
  return localListContent(filters);
}

export async function getContent(id: string): Promise<ContentDetail> {
  const detail = localGetContent(id);
  if (!detail) throw new Error(`Content not found: ${id}`);
  return detail;
}

// --- Mock Session API ---

let sessionCounter = 0;
const sessions = new Map<string, Session>();

export async function createSession(contentId: string): Promise<Session> {
  const id = `mock-session-${++sessionCounter}`;
  const session: Session = {
    id,
    contentId,
    status: 'active',
    segmentScores: [],
    createdAt: new Date().toISOString(),
  };
  sessions.set(id, session);
  return session;
}

export async function getSession(sessionId: string): Promise<Session> {
  const session = sessions.get(sessionId);
  if (!session) throw new Error(`Session not found: ${sessionId}`);
  return session;
}

export async function analyzeRecording(
  sessionId: string,
  segmentIndex: number,
  expectedText: string,
): Promise<AnalysisResult> {
  const words = expectedText.split(/\s+/);
  const maxScore = words.length * 10;
  const score = Math.round(maxScore * 0.8);

  const result: AnalysisResult = {
    segmentIndex,
    score,
    maxScore,
    wordScores: words.map((w) => ({
      expected: w,
      spoken: w,
      score: 1.0,
      feedback: undefined,
    })),
    overallFeedback: 'Good pronunciation!',
  };

  const session = sessions.get(sessionId);
  if (session) {
    session.segmentScores.push({ segmentIndex, score, maxScore });
  }

  return result;
}

// --- Async Analysis (start + poll pattern) ---

const pendingJobs = new Map<string, { sessionId: string; segmentIndex: number; expectedText: string; pollCount: number }>();
let jobCounter = 0;

export async function startAnalysis(
  sessionId: string,
  segmentIndex: number,
  expectedText: string,
): Promise<{ jobId: string; status: string }> {
  const jobId = `mock-job-${++jobCounter}`;
  pendingJobs.set(jobId, { sessionId, segmentIndex, expectedText, pollCount: 0 });
  return { jobId, status: 'IN_PROGRESS' };
}

export async function getAnalysisStatus(
  _sessionId: string,
  jobId: string,
): Promise<{ jobId: string; status: string; segmentIndex?: number; score?: number; maxScore?: number; wordScores?: Array<{ expected: string; spoken: string; score: number; feedback?: string }> }> {
  const job = pendingJobs.get(jobId);
  if (!job) return { jobId, status: 'FAILED' };

  job.pollCount++;
  // Complete after 1 poll
  if (job.pollCount >= 1) {
    const result = await analyzeRecording(job.sessionId, job.segmentIndex, job.expectedText);
    pendingJobs.delete(jobId);
    return { jobId, status: 'COMPLETED', segmentIndex: result.segmentIndex, score: result.score, maxScore: result.maxScore, wordScores: result.wordScores };
  }
  return { jobId, status: 'IN_PROGRESS' };
}

// --- Mock Scoring API ---

export async function getScoresSummary(): Promise<ScoresSummary> {
  const stored = localStorage.getItem('mock-scores');
  if (stored) {
    return JSON.parse(stored) as ScoresSummary;
  }
  return {
    cumulative: { totalScore: 0, totalMaxScore: 0, contentItemsCompleted: 0 },
    weekly: { yearWeek: currentYearWeek(), weeklyScore: 0, sessionsCompleted: 0 },
    recentScores: [],
  };
}

export async function getContentScores(contentId: string): Promise<ContentScores> {
  return { contentId, sessions: [] };
}

export async function getWeeklyScores(): Promise<WeeklyScoresResponse> {
  return { weeks: [] };
}

// --- Mock TTS ---

export async function getTTS(text: string): Promise<TTSResult> {
  // In local mode, use browser speech synthesis directly
  if ('speechSynthesis' in window) {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'de-DE';
    u.rate = 0.8;
    speechSynthesis.speak(u);
  }
  return { audioUrl: '' };
}

// --- Mock Translation ---

export async function translate(text: string): Promise<TranslationResult> {
  // Common IPA pronunciations for basic German words
  const ipaMap: Record<string, string> = {
    'ich': 'ɪç', 'du': 'duː', 'er': 'eːɐ̯', 'sie': 'ziː', 'wir': 'viːɐ̯',
    'ist': 'ɪst', 'bin': 'bɪn', 'habe': 'haːbə', 'hat': 'hat', 'sind': 'zɪnt',
    'und': 'ʊnt', 'oder': 'oːdɐ', 'aber': 'aːbɐ', 'nicht': 'nɪçt', 'kein': 'kaɪ̯n',
    'gut': 'ɡuːt', 'schlecht': 'ʃlɛçt', 'groß': 'ɡʁoːs', 'klein': 'klaɪ̯n',
    'ja': 'jaː', 'nein': 'naɪ̯n', 'danke': 'daŋkə', 'bitte': 'bɪtə',
    'hallo': 'haloː', 'morgen': 'mɔʁɡn̩', 'heute': 'hɔɪ̯tə', 'guten': 'ɡuːtn̩',
    'tag': 'taːk', 'nacht': 'naxt', 'haus': 'haʊ̯s', 'schule': 'ʃuːlə',
    'wasser': 'vasɐ', 'brot': 'bʁoːt', 'milch': 'mɪlç', 'kaffee': 'kafeː',
  };

  // Search local content for pre-stored translations
  const allContent = localListContent();
  for (const item of allContent.items) {
    const detail = localGetContent(item.id);
    if (!detail) continue;
    for (const seg of detail.segments) {
      for (const word of seg.words) {
        if (word.german.toLowerCase().replace(/[.,!?;:]$/, '') === text.toLowerCase().replace(/[.,!?;:]$/, '')) {
          const cleanWord = text.toLowerCase().replace(/[.,!?;:]$/, '');
          if (word.english) return { translation: word.english, ipa: ipaMap[cleanWord] }; break;
        }
      }
    }
  }
  const cleanWord = text.toLowerCase().replace(/[.,!?;:]$/, '');
  return { translation: '[translation unavailable]', ipa: ipaMap[cleanWord] };
}

// --- Mock Exercises ---

let exerciseSetCounter = 0;

export async function generateExercises(sessionId: string): Promise<ExerciseSet> {
  const session = sessions.get(sessionId);
  const contentId = session?.contentId ?? 'unknown';
  const detail = localGetContent(contentId);
  const words = detail?.segments.flatMap((s) => s.words).slice(0, 4) ?? [];

  const exercises: Exercise[] = words.map((w, i) => ({
    id: `ex-${++exerciseSetCounter}-${i}`,
    type: 'vocabulary' as const,
    question: `What does "${w.german}" mean?`,
    options: [w.english, 'house', 'car', 'tree'].sort(() => Math.random() - 0.5),
    correctAnswer: w.english,
  }));

  return {
    id: `eset-${exerciseSetCounter}`,
    sessionId,
    exercises,
    status: 'pending',
  };
}

export async function submitExercises(id: string, answers: ExerciseAnswer[]): Promise<ExerciseSubmitResult> {
  return {
    id,
    results: answers.map((a) => ({
      exerciseId: a.exerciseId,
      correct: true,
      correctAnswer: a.answer,
    })),
  };
}

export async function getExercises(id: string): Promise<ExerciseSet> {
  return { id, sessionId: '', exercises: [], status: 'completed' };
}

// --- Helpers ---

function currentYearWeek(): string {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 1);
  const week = Math.ceil(((now.getTime() - start.getTime()) / 86400000 + start.getDay() + 1) / 7);
  return `${now.getFullYear()}-W${String(week).padStart(2, '0')}`;
}
