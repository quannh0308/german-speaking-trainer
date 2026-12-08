import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { saveActivityScore } from '../services/activity-scores';
import {
  findDialog,
  correctReply,
  buildSentencePool,
  makePickOptions,
  makePickOptionsFrom,
  makeWordTiles,
  isAssemblyCorrect,
  RECOVERY_TURNS,
  MODE_META,
  PRACTICE_MODES,
  type PracticeMode,
  type WordTilesSetup,
} from '../utils/conversation-practice';
import type { Dialog, DialogTurn } from '@german-trainer/shared';
import { fetchAiDistractors } from '../services/conversation-ai';
import FreeChat from './FreeChat';

interface ChatEntry {
  speaker: 'npc' | 'user';
  german: string;
  english: string;
  correct?: boolean;
  isRecovery?: boolean;
}

/**
 * ConversationPractice — the silent (no-microphone) counterpart to DialogPlayer.
 * The NPC still speaks via the browser's German speech synthesis, but the learner
 * responds by tapping/typing instead of recording. Three modes share this screen:
 *   pick     → multiple-choice reply
 *   build    → assemble the reply from word tiles
 *   simulate → branching pick; a wrong choice inserts an NPC recovery turn and retries
 *   freechat → open-ended AI conversation (delegated to <FreeChat/>)
 *
 * This top-level component only dispatches on mode so the Rules of Hooks stay
 * clean — Free Chat has a very different shape from the scripted modes.
 */
export default function ConversationPractice() {
  const [params] = useSearchParams();
  const mode = (params.get('mode') as PracticeMode) || 'pick';
  const validMode = PRACTICE_MODES.includes(mode) ? mode : 'pick';
  if (validMode === 'freechat') return <FreeChat />;
  return <ScriptedPractice validMode={validMode} />;
}

function ScriptedPractice({ validMode }: { validMode: PracticeMode }) {
  const { dialogId } = useParams<{ dialogId: string }>();
  const navigate = useNavigate();

  const dialog = useMemo<Dialog | null>(() => (dialogId ? findDialog(dialogId) : null), [dialogId]);
  const pool = useMemo(() => (dialog ? buildSentencePool(dialog) : []), [dialog]);

  const [chat, setChat] = useState<ChatEntry[]>([]);
  const [turnIdx, setTurnIdx] = useState(0);
  const [answered, setAnswered] = useState<{ correct: boolean; choice: string } | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [muted, setMuted] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const scoreSavedRef = useRef(false);
  const recoveryCountRef = useRef(0);
  const userTurnTotal = useMemo(
    () => (dialog ? dialog.turns.filter((t) => t.speaker === 'user').length : 0),
    [dialog],
  );

  const speak = useCallback(
    (text: string) => {
      if (muted || typeof window === 'undefined' || !window.speechSynthesis) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'de-DE';
      u.rate = 0.9;
      window.speechSynthesis.speak(u);
    },
    [muted],
  );

  // Auto-advance through NPC turns: speak them, push to chat, then stop on the next user turn.
  useEffect(() => {
    if (!dialog || turnIdx >= dialog.turns.length) return;
    const turn = dialog.turns[turnIdx];
    if (turn.speaker !== 'npc') return;
    speak(turn.german);
    const delay = Math.min(Math.max(turn.german.length * 55, 1400), 4500);
    const timer = setTimeout(() => {
      setChat((prev) => [...prev, { speaker: 'npc', german: turn.german, english: turn.english }]);
      setTurnIdx((i) => i + 1);
    }, delay);
    return () => clearTimeout(timer);
  }, [dialog, turnIdx, speak]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat, answered]);

  const currentTurn: DialogTurn | null =
    dialog && turnIdx < dialog.turns.length && dialog.turns[turnIdx].speaker === 'user'
      ? dialog.turns[turnIdx]
      : null;

  // Multiple-choice options: AI-tailored distractors when available, else the
  // local cross-scenario pool. Seeded synchronously so the UI never blocks,
  // then upgraded in place when Bedrock responds.
  const [options, setOptions] = useState<string[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  useEffect(() => {
    if (!currentTurn || !dialog || validMode === 'build') {
      setOptions([]);
      return;
    }
    let cancelled = false;
    // Immediate local options so the turn is instantly playable.
    setOptions(makePickOptions(currentTurn, pool, 4));
    setAiLoading(true);
    fetchAiDistractors(dialog, currentTurn, 3)
      .then((ai) => {
        if (cancelled || ai.length === 0) return;
        setOptions(makePickOptionsFrom(currentTurn, ai, pool, 4));
      })
      .finally(() => {
        if (!cancelled) setAiLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentTurn, dialog, pool, validMode]);

  const tiles = useMemo<WordTilesSetup | null>(
    () => (currentTurn && validMode === 'build' ? makeWordTiles(currentTurn, pool) : null),
    [currentTurn, pool, validMode],
  );

  const isComplete = !!dialog && turnIdx >= dialog.turns.length;

  // Persist a score once when the dialog finishes.
  useEffect(() => {
    if (!isComplete || scoreSavedRef.current || userTurnTotal === 0) return;
    scoreSavedRef.current = true;
    const pct = Math.round((correctCount / userTurnTotal) * 100);
    saveActivityScore('conversation', pct, 100, {
      dialogId,
      mode: validMode,
      turnsCompleted: userTurnTotal,
      attempts,
      silent: true,
    });
  }, [isComplete, correctCount, userTurnTotal, attempts, dialogId, validMode]);

  function advance(correct: boolean, label: string) {
    if (!currentTurn) return;
    // Record the learner's reply bubble.
    setChat((prev) => [
      ...prev,
      { speaker: 'user', german: label, english: currentTurn.english, correct },
    ]);
    setAttempts((a) => a + 1);

    // Simulator: a wrong reply (first time on this turn) triggers an NPC recovery + retry.
    if (validMode === 'simulate' && !correct && recoveryCountRef.current < 1) {
      recoveryCountRef.current += 1;
      const recovery = RECOVERY_TURNS[Math.floor(Math.random() * RECOVERY_TURNS.length)];
      setTimeout(() => speak(recovery.german), 200);
      setChat((prev) => [
        ...prev,
        { speaker: 'npc', german: recovery.german, english: recovery.english, isRecovery: true },
      ]);
      setAnswered(null);
      return; // stay on the same user turn for a retry
    }

    if (correct) setCorrectCount((c) => c + 1);
    recoveryCountRef.current = 0;
    setAnswered(null);
    setTurnIdx((i) => i + 1);
  }

  function restart() {
    setChat([]);
    setTurnIdx(0);
    setAnswered(null);
    setCorrectCount(0);
    setAttempts(0);
    scoreSavedRef.current = false;
    recoveryCountRef.current = 0;
  }

  if (!dialog) {
    return (
      <div className="text-center py-16">
        <p className="text-gray-500 dark:text-gray-400 mb-4">Scenario not found.</p>
        <button onClick={() => navigate('/conversations')} className="px-4 py-2 bg-indigo-600 text-white rounded-lg">
          Back to Conversations
        </button>
      </div>
    );
  }

  const meta = MODE_META[validMode];
  const answeredTurns = chat.filter((c) => c.speaker === 'user' && !c.isRecovery).length;

  return (
    <div className="max-w-2xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-1">
        <button onClick={() => navigate('/conversations')} className="text-indigo-600 hover:text-indigo-800">
          ← Back
        </button>
        <span className="text-3xl">{dialog.scenarioEmoji}</span>
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">{dialog.scenario}</h2>
        <span className="px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
          {dialog.level}
        </span>
      </div>
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {meta.emoji} {meta.label} · 🔇 no microphone needed
          {aiLoading && <span className="ml-2 text-indigo-500">✨ tailoring options…</span>}
        </p>
        <button
          onClick={() => setMuted((m) => !m)}
          className="text-xs text-gray-500 dark:text-gray-400 hover:text-indigo-600"
          title="Toggle the NPC voice"
        >
          {muted ? '🔇 Voice off' : '🔊 Voice on'}
        </button>
      </div>

      {/* Progress */}
      {userTurnTotal > 0 && !isComplete && (
        <div className="h-1.5 w-full bg-gray-200 dark:bg-gray-700 rounded-full mb-4 overflow-hidden">
          <div
            className="h-full bg-indigo-600 transition-all"
            style={{ width: `${Math.round((answeredTurns / userTurnTotal) * 100)}%` }}
          />
        </div>
      )}

      {/* Chat transcript */}
      <div className="space-y-3 mb-4 max-h-[46vh] overflow-y-auto px-1">
        {chat.map((c, i) => (
          <div key={i} className={`flex ${c.speaker === 'npc' ? 'justify-start' : 'justify-end'}`}>
            <div
              className={`max-w-[80%] rounded-xl px-4 py-2 ${
                c.speaker === 'npc'
                  ? c.isRecovery
                    ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700'
                    : 'bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-white'
                  : c.correct
                    ? 'bg-indigo-600 text-white'
                    : 'bg-red-500/90 text-white'
              }`}
            >
              <p className="font-medium">
                {c.speaker === 'user' && (c.correct ? '✓ ' : '✗ ')}
                {c.german}
              </p>
              <p className="text-xs opacity-70 mt-0.5">{c.english}</p>
            </div>
          </div>
        ))}
        <div ref={chatEndRef} />
      </div>

      {/* Active user turn */}
      {currentTurn && (
        <div className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700 shadow-sm">
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">Your turn:</p>
          <p className="font-medium text-gray-900 dark:text-white mb-3">
            {currentTurn.prompt || 'Choose your reply'}
          </p>

          {validMode === 'build' && tiles ? (
            <BuildTiles
              key={turnIdx}
              setup={tiles}
              onSubmit={(assembled, ok) => {
                setAnswered({ correct: ok, choice: assembled });
              }}
              locked={!!answered}
            />
          ) : (
            <div className="grid grid-cols-1 gap-2">
              {options.map((opt) => {
                const isChoice = answered?.choice === opt;
                const showAsCorrect = !!answered && opt === correctReply(currentTurn);
                return (
                  <button
                    key={opt}
                    onClick={() => {
                      if (answered) return;
                      const ok = opt === correctReply(currentTurn);
                      setAnswered({ correct: ok, choice: opt });
                      if (!muted) speak(opt);
                    }}
                    disabled={!!answered}
                    className={`w-full text-left rounded-lg border px-4 py-3 text-sm transition-colors dark:text-white ${
                      isChoice
                        ? answered!.correct
                          ? 'border-green-500 bg-green-100 dark:bg-green-900/40'
                          : 'border-red-500 bg-red-100 dark:bg-red-900/40'
                        : showAsCorrect
                          ? 'border-green-500 bg-green-100 dark:bg-green-900/40'
                          : 'border-gray-200 dark:border-gray-600 hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          )}

          {/* Feedback + next */}
          {answered && (
            <div className="mt-4">
              <div
                className={`rounded-lg p-3 mb-3 text-center font-medium ${
                  answered.correct
                    ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
                    : 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
                }`}
              >
                {answered.correct
                  ? '✅ Genau! That fits perfectly.'
                  : validMode === 'simulate'
                    ? '❌ Not quite — listen to the reply and try again.'
                    : `❌ The natural reply is: "${correctReply(currentTurn)}"`}
              </div>
              <button
                onClick={() => advance(answered.correct, answered.choice)}
                className="px-6 py-2 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700"
              >
                {validMode === 'simulate' && !answered.correct ? 'Try again →' : 'Next →'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Completion */}
      {isComplete && (
        <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 text-center">
          <p className="text-3xl mb-2">🎉</p>
          <h3 className="text-xl font-bold text-gray-900 dark:text-white">Conversation complete!</h3>
          <p className="text-2xl font-bold mt-2 text-indigo-600">
            {Math.round((correctCount / Math.max(1, userTurnTotal)) * 100)}%
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            {correctCount} / {userTurnTotal} replies correct · {attempts} taps
          </p>
          <div className="flex gap-3 justify-center mt-4 flex-wrap">
            <button onClick={restart} className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">
              Try Again
            </button>
            <button
              onClick={() => navigate('/conversations')}
              className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-300"
            >
              Back to List
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * BuildTiles — word-order drill. The learner taps tiles to assemble a sentence,
 * can remove the last tile, and submits to grade against the correct token order.
 */
function BuildTiles({
  setup,
  onSubmit,
  locked,
}: {
  setup: WordTilesSetup;
  onSubmit: (assembled: string, correct: boolean) => void;
  locked: boolean;
}) {
  const [bank, setBank] = useState<string[]>(setup.tiles);
  const [picked, setPicked] = useState<{ word: string; from: number }[]>([]);

  function pick(word: string, idx: number) {
    if (locked) return;
    setPicked((p) => [...p, { word, from: idx }]);
    setBank((b) => b.filter((_, i) => i !== idx));
  }

  function undo() {
    if (locked || picked.length === 0) return;
    const last = picked[picked.length - 1];
    setPicked((p) => p.slice(0, -1));
    setBank((b) => [...b, last.word]);
  }

  function submit() {
    const assembled = picked.map((p) => p.word);
    onSubmit(assembled.join(' '), isAssemblyCorrect(setup, assembled));
  }

  return (
    <div>
      {/* Assembly area */}
      <div className="min-h-[3rem] rounded-lg border border-dashed border-gray-300 dark:border-gray-600 p-2 mb-3 flex flex-wrap gap-2 items-center">
        {picked.length === 0 && <span className="text-sm text-gray-400 px-2">Tap words to build your reply…</span>}
        {picked.map((p, i) => (
          <span key={i} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-sm font-medium">
            {p.word}
          </span>
        ))}
      </div>

      {/* Word bank */}
      <div className="flex flex-wrap gap-2 mb-3">
        {bank.map((w, i) => (
          <button
            key={`${w}-${i}`}
            onClick={() => pick(w, i)}
            disabled={locked}
            className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white text-sm font-medium hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 disabled:opacity-50"
          >
            {w}
          </button>
        ))}
      </div>

      {!locked && (
        <div className="flex gap-3">
          <button
            onClick={submit}
            disabled={picked.length === 0}
            className="px-5 py-2 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            Check
          </button>
          <button
            onClick={undo}
            disabled={picked.length === 0}
            className="px-4 py-2 text-sm text-gray-500 hover:text-gray-700 disabled:opacity-30"
          >
            ⌫ Undo
          </button>
        </div>
      )}
    </div>
  );
}
