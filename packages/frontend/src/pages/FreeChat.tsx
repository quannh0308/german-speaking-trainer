import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { saveActivityScore } from '../services/activity-scores';
import type { Dialog } from '@german-trainer/shared';
import { findDialog } from '../utils/conversation-practice';
import { fetchAiTurn, type AiTurnOption } from '../services/conversation-ai';

interface ChatEntry {
  speaker: 'npc' | 'user';
  german: string;
  english: string;
  good?: boolean;
}

const MAX_TURNS = 8; // safety cap so a session always ends

/**
 * FreeChat — open-ended, Bedrock-driven conversation practice (no script).
 * The NPC's lines and the candidate replies are generated live by the
 * /conversation (op: "turn") endpoint. The learner still answers silently by
 * tapping a reply. Falls back to a clear message if the AI is unavailable.
 */
export default function FreeChat() {
  const { dialogId } = useParams<{ dialogId: string }>();
  const navigate = useNavigate();
  const dialog: Dialog | null = dialogId ? findDialog(dialogId) : null;

  const [chat, setChat] = useState<ChatEntry[]>([]);
  const [options, setOptions] = useState<AiTurnOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [muted, setMuted] = useState(false);
  const [turnCount, setTurnCount] = useState(0);
  const [goodPicks, setGoodPicks] = useState(0);
  const [picks, setPicks] = useState(0);
  const [done, setDone] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const startedRef = useRef(false);
  const scoreSavedRef = useRef(false);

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

  // Advance the conversation: send history + the learner's reply, get the next NPC line.
  const advance = useCallback(
    async (history: ChatEntry[], userReply?: string) => {
      if (!dialog) return;
      setLoading(true);
      const resp = await fetchAiTurn({
        scenario: dialog.scenario,
        level: dialog.level,
        npcRole: dialog.characters?.[0]?.name,
        history: history.map((h) => ({ speaker: h.speaker, german: h.german })),
        userReply,
      });
      setLoading(false);
      if (!resp) {
        setError(true);
        return;
      }
      speak(resp.npc.german);
      setChat((prev) => [...prev, { speaker: 'npc', german: resp.npc.german, english: resp.npc.english }]);
      setOptions(resp.options);
      setTurnCount((t) => t + 1);
      if (resp.done) setDone(true);
    },
    [dialog, speak],
  );

  // Kick off the conversation once.
  useEffect(() => {
    if (startedRef.current || !dialog) return;
    startedRef.current = true;
    advance([]);
  }, [dialog, advance]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat, loading]);

  const isComplete = done || turnCount >= MAX_TURNS;

  useEffect(() => {
    if (!isComplete || scoreSavedRef.current || picks === 0) return;
    scoreSavedRef.current = true;
    const pct = Math.round((goodPicks / picks) * 100);
    saveActivityScore('conversation', pct, 100, {
      dialogId,
      mode: 'freechat',
      turnsCompleted: picks,
      silent: true,
      ai: true,
    });
  }, [isComplete, goodPicks, picks, dialogId]);

  function choose(opt: AiTurnOption) {
    if (loading) return;
    const next: ChatEntry[] = [
      ...chat,
      { speaker: 'user', german: opt.german, english: opt.english, good: opt.good },
    ];
    setChat(next);
    setOptions([]);
    setPicks((p) => p + 1);
    if (opt.good) setGoodPicks((g) => g + 1);
    if (!muted) speak(opt.german);
    if (turnCount < MAX_TURNS) advance(next, opt.german);
    else setDone(true);
  }

  function restart() {
    setChat([]);
    setOptions([]);
    setError(false);
    setTurnCount(0);
    setGoodPicks(0);
    setPicks(0);
    setDone(false);
    startedRef.current = false;
    scoreSavedRef.current = false;
  }

  if (!dialog) {
    return (
      <div className="text-center py-16">
        <p className="text-fg-subtle  mb-4">Scenario not found.</p>
        <button onClick={() => navigate('/conversations')} className="px-4 py-2 bg-accent text-accent-fg rounded-lg">
          Back to Conversations
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-1">
        <button onClick={() => navigate('/conversations')} className="text-accent hover:text-accent-strong">
          ← Back
        </button>
        <span className="text-3xl">{dialog.scenarioEmoji}</span>
        <h2 className="text-xl font-bold text-fg ">{dialog.scenario}</h2>
        <span className="px-2 py-0.5 rounded text-xs font-medium bg-success-soft text-success-strong  ">
          {dialog.level}
        </span>
      </div>
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-fg-subtle ">🗣️ Free Chat · ✨ AI-driven · 🔇 no microphone needed</p>
        <button
          onClick={() => setMuted((m) => !m)}
          className="text-xs text-fg-subtle  hover:text-accent"
          title="Toggle the NPC voice"
        >
          {muted ? '🔇 Voice off' : '🔊 Voice on'}
        </button>
      </div>

      {/* Transcript */}
      <div className="space-y-3 mb-4 max-h-[50vh] overflow-y-auto px-1">
        {chat.map((c, i) => (
          <div key={i} className={`flex ${c.speaker === 'npc' ? 'justify-start' : 'justify-end'}`}>
            <div
              className={`max-w-[80%] rounded-xl px-4 py-2 ${
                c.speaker === 'npc'
                  ? 'bg-surface-3  text-fg '
                  : c.good
                    ? 'bg-accent text-accent-fg'
                    : 'bg-warning/90 text-white'
              }`}
            >
              <p className="font-medium">{c.german}</p>
              <p className="text-xs opacity-70 mt-0.5">{c.english}</p>
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="rounded-xl px-4 py-2 bg-surface-3  text-fg-subtle  text-sm">
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-accent border-t-transparent" />
                denkt nach…
              </span>
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Error state */}
      {error && (
        <div className="bg-warning-soft  border border-warning  rounded-xl p-4 text-center">
          <p className="text-warning-strong  mb-3">
            The AI conversation partner isn't reachable right now. Try a scripted mode instead — it works fully offline.
          </p>
          <div className="flex gap-3 justify-center">
            <button onClick={restart} className="px-4 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-strong">
              Retry
            </button>
            <button
              onClick={() => navigate(`/conversations/${dialogId}/practice?mode=pick`)}
              className="px-4 py-2 bg-surface-3  text-fg-muted  rounded-lg"
            >
              Switch to Pick the Reply
            </button>
          </div>
        </div>
      )}

      {/* Reply options */}
      {!isComplete && !error && options.length > 0 && (
        <div className="bg-surface  rounded-xl p-4 border border-border  shadow-sm">
          <p className="text-sm text-fg-muted  mb-3">Your reply:</p>
          <div className="grid grid-cols-1 gap-2">
            {options.map((opt, i) => (
              <button
                key={i}
                onClick={() => choose(opt)}
                disabled={loading}
                className="w-full text-left rounded-lg border px-4 py-3 text-sm transition-colors  border-border  hover:border-accent hover:bg-accent-soft  disabled:opacity-50"
              >
                {opt.german}
                <span className="block text-xs text-fg-subtle ">{opt.english}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Completion */}
      {isComplete && !error && (
        <div className="bg-surface  rounded-xl p-6 border border-border  text-center">
          <p className="text-3xl mb-2">🎉</p>
          <h3 className="text-xl font-bold text-fg ">Nice conversation!</h3>
          <p className="text-2xl font-bold mt-2 text-accent">
            {picks > 0 ? Math.round((goodPicks / picks) * 100) : 0}%
          </p>
          <p className="text-sm text-fg-subtle  mt-1">
            {goodPicks} / {picks} natural replies
          </p>
          <div className="flex gap-3 justify-center mt-4 flex-wrap">
            <button onClick={restart} className="px-4 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-strong">
              Chat Again
            </button>
            <button
              onClick={() => navigate('/conversations')}
              className="px-4 py-2 bg-surface-3  text-fg-muted  rounded-lg hover:bg-border-strong"
            >
              Back to List
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
