import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { saveActivityScore } from '../services/activity-scores';
import { createSession, uploadRecording, analyzeRecording } from '../services/session-api';
import type { Dialog, DialogTurn, WordScore } from '@german-trainer/shared';

interface TurnResult {
  turn: DialogTurn;
  userText?: string;
  score?: number;
  wordScores?: WordScore[];
  scoringMethod?: string;
}

const dialogFiles = import.meta.glob('/data/dialogs/*.json', { eager: true }) as Record<string, { default?: Dialog } & Dialog>;

function findDialog(dialogId: string): Dialog | null {
  for (const m of Object.values(dialogFiles)) {
    const d = ('default' in m && m.default) ? m.default : m as Dialog;
    if (d.id === dialogId) return d;
  }
  return null;
}

export default function DialogPlayer() {
  const { dialogId } = useParams<{ dialogId: string }>();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [currentTurn, setCurrentTurn] = useState(0);
  const [results, setResults] = useState<TurnResult[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [showExpected, setShowExpected] = useState(false);
  const [turnScore, setTurnScore] = useState<number | null>(null);
  const [turnWordScores, setTurnWordScores] = useState<WordScore[]>([]);
  const [showNextButton, setShowNextButton] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const sessionIdRef = useRef<string | null>(null);
  const turnIndexRef = useRef(0);
  const synthRef = useRef(window.speechSynthesis);
  const dialogScoreSavedRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (dialogId) {
      const d = findDialog(dialogId);
      setDialog(d);
      // Create a session for this dialog
      createSession(dialogId).then(s => { sessionIdRef.current = s.id; }).catch(() => {});
    }
  }, [dialogId]);

  useEffect(() => {
    if (!dialog || currentTurn >= dialog.turns.length) return;
    const turn = dialog.turns[currentTurn];
    if (turn.speaker === 'npc') {
      speakNpc(turn.german);
      const delay = Math.max(turn.german.length * 60, 2000);
      const timer = setTimeout(() => {
        setResults(prev => [...prev, { turn }]);
        setCurrentTurn(prev => prev + 1);
      }, delay);
      return () => clearTimeout(timer);
    }
  }, [currentTurn, dialog]);

  function speakNpc(text: string) {
    synthRef.current.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'de-DE';
    u.rate = 0.85;
    synthRef.current.speak(u);
  }

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus' : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.onstop = () => handleRecordingComplete();
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
    } catch {
      // Mic permission denied
    }
  }

  function stopRecording() {
    mediaRecorderRef.current?.stop();
    streamRef.current?.getTracks().forEach(t => t.stop());
    setIsRecording(false);
  }

  async function handleRecordingComplete() {
    if (!dialog || !sessionIdRef.current) return;
    const blob = new Blob(chunksRef.current, { type: mediaRecorderRef.current?.mimeType || 'audio/webm' });
    if (blob.size === 0) return;

    setIsAnalyzing(true);
    const turn = dialog.turns[currentTurn];
    const expectedText = turn.expected || turn.german;
    const segIdx = turnIndexRef.current++;

    try {
      await uploadRecording(sessionIdRef.current, segIdx, blob);
      const result = await analyzeRecording(sessionIdRef.current, segIdx, expectedText);
      const pct = result.maxScore > 0 ? Math.round((result.score / result.maxScore) * 100) : 0;
      setTurnScore(pct);
      setTurnWordScores(result.wordScores || []);
      setResults(prev => [...prev, {
        turn,
        userText: result.wordScores?.map(w => w.spoken).join(' ') || '(analyzed)',
        score: pct,
        wordScores: result.wordScores,
        scoringMethod: 'sagemaker',
      }]);
    } catch {
      // Fallback: just mark as attempted with no score
      setTurnScore(null);
      setResults(prev => [...prev, { turn, userText: '(analysis failed)', score: 0, scoringMethod: 'error' }]);
    }
    setIsAnalyzing(false);
    setShowNextButton(true);
  }

  function advanceToNext() {
    setTurnScore(null);
    setTurnWordScores([]);
    setShowNextButton(false);
    setCurrentTurn(prev => prev + 1);
  }

  function skipTurn() {
    if (!dialog) return;
    const turn = dialog.turns[currentTurn];
    setResults(prev => [...prev, { turn, userText: '(skipped)', score: 0 }]);
    setTurnScore(null);
    setTurnWordScores([]);
    setShowNextButton(false);
    setCurrentTurn(prev => prev + 1);
  }

  if (!dialog) {
    return <p className="text-center text-fg-subtle mt-8">Dialog not found.</p>;
  }

  const isComplete = currentTurn >= dialog.turns.length;
  const userResults = results.filter(r => r.turn.speaker === 'user');
  const avgScore = userResults.length > 0
    ? Math.round(userResults.reduce((sum, r) => sum + (r.score ?? 0), 0) / userResults.length)
    : 0;

  if (isComplete && !dialogScoreSavedRef.current) {
    dialogScoreSavedRef.current = true;
    saveActivityScore('conversation', avgScore, 100, { dialogId, turnsCompleted: userResults.length });
  }

  function wordScoreColor(score: number) {
    if (score >= 90) return 'text-success ';
    if (score >= 75) return 'text-warning ';
    return 'text-danger ';
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/conversations')} className="text-accent hover:text-accent-strong">← Back</button>
        <span className="text-3xl">{dialog.scenarioEmoji}</span>
        <h2 className="text-xl font-bold text-fg ">{dialog.scenario}</h2>
        <span className="px-2 py-0.5 rounded text-xs font-medium bg-success-soft text-success-strong">{dialog.level}</span>
      </div>

      {/* Chat messages */}
      <div className="space-y-3 mb-6 max-h-[50vh] overflow-y-auto px-2">
        {results.map((r, i) => (
          <div key={i} className={`flex ${r.turn.speaker === 'npc' ? 'justify-start' : 'justify-end'}`}>
            <div className={`max-w-[80%] rounded-xl px-4 py-2 ${
              r.turn.speaker === 'npc'
                ? 'bg-surface-3  text-fg '
                : 'bg-accent text-accent-fg'
            }`}>
              {r.turn.speaker === 'user' && r.wordScores && r.wordScores.length > 0 ? (
                <p className="font-medium">
                  {r.wordScores.map((ws, wi) => (
                    <span key={wi} className={wordScoreColor(Math.round(ws.score * 100))}>{ws.spoken} </span>
                  ))}
                </p>
              ) : (
                <p className="font-medium">{r.turn.speaker === 'user' && r.userText ? r.userText : r.turn.german}</p>
              )}
              <p className="text-xs opacity-70 mt-1">{r.turn.english}</p>
              {r.score !== undefined && r.score > 0 && (
                <p className={`text-xs mt-1 font-bold ${r.score >= 80 ? 'text-success-soft' : r.score >= 50 ? 'text-warning-soft' : 'text-danger-soft'}`}>
                  Score: {r.score}%
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Current turn prompt */}
      {!isComplete && dialog.turns[currentTurn].speaker === 'user' && (
        <div className="bg-surface  rounded-xl p-4 border border-border  shadow-sm">
          <p className="text-sm text-fg-muted  mb-1">Your turn:</p>
          <p className="font-medium text-fg  mb-3">{dialog.turns[currentTurn].prompt || 'Respond in German'}</p>

          {showExpected && (
            <p className="text-sm text-fg-subtle  italic mb-3">
              💡 {dialog.turns[currentTurn].expected || dialog.turns[currentTurn].german}
            </p>
          )}

          {/* Per-word score feedback */}
          {turnWordScores.length > 0 && (
            <div className="mb-3 p-2 bg-surface-2  rounded-lg">
              <div className="flex flex-wrap gap-1">
                {turnWordScores.map((ws, i) => (
                  <span key={i} className={`px-1.5 py-0.5 rounded text-sm font-medium ${wordScoreColor(Math.round(ws.score * 100))}`}>
                    {ws.spoken || ws.expected}
                    <span className="text-xs ml-0.5 opacity-70">{Math.round(ws.score * 100)}%</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {turnScore !== null && (
            <p className={`text-lg font-bold mb-2 ${turnScore >= 80 ? 'text-success' : turnScore >= 50 ? 'text-warning' : 'text-danger'}`}>
              Score: {turnScore}%
            </p>
          )}

          {isAnalyzing && (
            <div className="flex items-center gap-2 mb-3 text-sm text-fg-subtle">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
              Analyzing pronunciation...
            </div>
          )}

          <div className="flex items-center gap-3">
            {showNextButton ? (
              <button onClick={advanceToNext} className="px-4 py-2 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-strong">
                Next →
              </button>
            ) : (
              <button
                onClick={isRecording ? stopRecording : startRecording}
                disabled={isAnalyzing}
                className={`px-4 py-2 rounded-lg font-medium text-white transition-colors ${
                  isRecording ? 'bg-danger hover:bg-danger animate-pulse' : isAnalyzing ? 'bg-border-strong cursor-not-allowed' : 'bg-accent hover:bg-accent-strong'
                }`}
              >
                {isRecording ? '⏹ Stop' : '🎤 Record'}
              </button>
            )}
            <button onClick={() => setShowExpected(!showExpected)} className="text-sm text-fg-subtle hover:text-fg-muted">
              {showExpected ? 'Hide hint' : 'Show hint'}
            </button>
            {!showNextButton && (
              <button onClick={skipTurn} className="text-sm text-fg-subtle hover:text-fg-muted">Skip →</button>
            )}
          </div>
        </div>
      )}

      {/* Completion */}
      {isComplete && (
        <div className="bg-surface  rounded-xl p-6 border border-border  text-center">
          <p className="text-3xl mb-2">🎉</p>
          <h3 className="text-xl font-bold text-fg ">Dialog Complete!</h3>
          <p className="text-2xl font-bold mt-2 text-accent">{avgScore}%</p>
          <p className="text-sm text-fg-subtle mt-1">Average pronunciation score (SageMaker)</p>
          <div className="flex gap-3 justify-center mt-4">
            <button onClick={() => { setCurrentTurn(0); setResults([]); turnIndexRef.current = 0; dialogScoreSavedRef.current = false; createSession(dialogId!).then(s => { sessionIdRef.current = s.id; }).catch(() => {}); }} className="px-4 py-2 bg-accent text-accent-fg rounded-lg hover:bg-accent-strong">
              Try Again
            </button>
            <button onClick={() => navigate('/conversations')} className="px-4 py-2 bg-surface-3  text-fg-muted  rounded-lg hover:bg-border-strong">
              Back to List
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
