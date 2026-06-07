import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { saveActivityScore } from '../services/activity-scores';

interface DialogTurn {
  speaker: 'npc' | 'user';
  german: string;
  english: string;
  prompt?: string;
  expected?: string;
  alternatives?: string[];
}

interface Dialog {
  id: string;
  level: string;
  scenario: string;
  scenarioEmoji: string;
  characters: { name: string; voice: string }[];
  turns: DialogTurn[];
}

interface TurnResult {
  turn: DialogTurn;
  userText?: string;
  score?: number;
}

const dialogFiles = import.meta.glob('/data/dialogs/*.json', { eager: true }) as Record<string, { default?: Dialog } & Dialog>;

function findDialog(dialogId: string): Dialog | null {
  for (const m of Object.values(dialogFiles)) {
    const d = ('default' in m && m.default) ? m.default : m as Dialog;
    if (d.id === dialogId) return d;
  }
  return null;
}

function scoreUtterance(spoken: string, expected: string, alternatives: string[] = []): number {
  const normalize = (s: string) => s.toLowerCase().replace(/[.,!?]/g, '').trim();
  const spokenNorm = normalize(spoken);
  const targets = [expected, ...alternatives].map(normalize);
  for (const t of targets) {
    if (spokenNorm === t) return 100;
  }
  // word overlap scoring
  const spokenWords = spokenNorm.split(/\s+/);
  const expectedWords = normalize(expected).split(/\s+/);
  const matches = spokenWords.filter(w => expectedWords.includes(w)).length;
  return Math.round((matches / Math.max(expectedWords.length, 1)) * 100);
}

export default function DialogPlayer() {
  const { dialogId } = useParams<{ dialogId: string }>();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [currentTurn, setCurrentTurn] = useState(0);
  const [results, setResults] = useState<TurnResult[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [showExpected, setShowExpected] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<any>(null);
  const [lastTranscript, setLastTranscript] = useState('');
  const [turnScore, setTurnScore] = useState<number | null>(null);
  const synthRef = useRef(window.speechSynthesis);
  const dialogScoreSavedRef = useRef(false);

  useEffect(() => {
    if (dialogId) {
      const d = findDialog(dialogId);
      setDialog(d);
    }
  }, [dialogId]);

  useEffect(() => {
    if (!dialog || currentTurn >= dialog.turns.length) return;
    const turn = dialog.turns[currentTurn];
    if (turn.speaker === 'npc') {
      speakNpc(turn.german);
      // auto-advance after TTS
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

  function startRecording() {
    setIsRecording(true);
    setLastTranscript('');
    setTurnScore(null);
    const SpeechRecognition = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
    if (!SpeechRecognition) return;
    const recognition = new (window as any).webkitSpeechRecognition();
    recognition.lang = 'de-DE';
    recognition.interimResults = false;
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setLastTranscript(transcript);
      finishUserTurn(transcript);
    };
    recognition.onerror = () => { setIsRecording(false); };
    recognition.onend = () => { setIsRecording(false); };
    recognition.start();
    recognitionRef.current = recognition;
  }

  function stopRecording() {
    recognitionRef.current?.stop();
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
  }

  function finishUserTurn(transcript: string) {
    if (!dialog) return;
    const turn = dialog.turns[currentTurn];
    const score = scoreUtterance(transcript, turn.expected || turn.german, turn.alternatives);
    setTurnScore(score);
    setResults(prev => [...prev, { turn, userText: transcript, score }]);
    setTimeout(() => {
      setTurnScore(null);
      setLastTranscript('');
      setCurrentTurn(prev => prev + 1);
    }, 2000);
  }

  function skipTurn() {
    if (!dialog) return;
    const turn = dialog.turns[currentTurn];
    setResults(prev => [...prev, { turn, userText: '(skipped)', score: 0 }]);
    setCurrentTurn(prev => prev + 1);
  }

  if (!dialog) {
    return <p className="text-center text-gray-500 mt-8">Dialog not found.</p>;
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

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/conversations')} className="text-indigo-600 hover:text-indigo-800">← Back</button>
        <span className="text-3xl">{dialog.scenarioEmoji}</span>
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">{dialog.scenario}</h2>
        <span className="px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">{dialog.level}</span>
      </div>

      {/* Chat messages */}
      <div className="space-y-3 mb-6 max-h-[50vh] overflow-y-auto px-2">
        {results.map((r, i) => (
          <div key={i} className={`flex ${r.turn.speaker === 'npc' ? 'justify-start' : 'justify-end'}`}>
            <div className={`max-w-[80%] rounded-xl px-4 py-2 ${
              r.turn.speaker === 'npc'
                ? 'bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-white'
                : 'bg-indigo-600 text-white'
            }`}>
              <p className="font-medium">{r.turn.speaker === 'user' && r.userText ? r.userText : r.turn.german}</p>
              <p className="text-xs opacity-70 mt-1">{r.turn.english}</p>
              {r.score !== undefined && (
                <p className={`text-xs mt-1 font-bold ${r.score >= 80 ? 'text-green-300' : r.score >= 50 ? 'text-yellow-300' : 'text-red-300'}`}>
                  Score: {r.score}%
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Current turn prompt */}
      {!isComplete && dialog.turns[currentTurn].speaker === 'user' && (
        <div className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700 shadow-sm">
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">Your turn:</p>
          <p className="font-medium text-gray-900 dark:text-white mb-3">{dialog.turns[currentTurn].prompt || 'Respond in German'}</p>

          {showExpected && (
            <p className="text-sm text-gray-400 dark:text-gray-500 italic mb-3">
              💡 {dialog.turns[currentTurn].expected || dialog.turns[currentTurn].german}
            </p>
          )}

          {lastTranscript && (
            <p className="text-sm text-indigo-600 mb-2">You said: "{lastTranscript}"</p>
          )}
          {turnScore !== null && (
            <p className={`text-sm font-bold mb-2 ${turnScore >= 80 ? 'text-green-600' : turnScore >= 50 ? 'text-yellow-600' : 'text-red-600'}`}>
              Score: {turnScore}%
            </p>
          )}

          <div className="flex items-center gap-3">
            <button
              onClick={isRecording ? stopRecording : startRecording}
              className={`px-4 py-2 rounded-lg font-medium text-white transition-colors ${
                isRecording ? 'bg-red-500 hover:bg-red-600 animate-pulse' : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              {isRecording ? '⏹ Stop' : '🎤 Record'}
            </button>
            <button onClick={() => setShowExpected(!showExpected)} className="text-sm text-gray-500 hover:text-gray-700">
              {showExpected ? 'Hide hint' : 'Show hint'}
            </button>
            <button onClick={skipTurn} className="text-sm text-gray-400 hover:text-gray-600">
              Skip →
            </button>
          </div>
        </div>
      )}

      {/* Completion */}
      {isComplete && (
        <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 text-center">
          <p className="text-3xl mb-2">🎉</p>
          <h3 className="text-xl font-bold text-gray-900 dark:text-white">Dialog Complete!</h3>
          <p className="text-2xl font-bold mt-2 text-indigo-600">{avgScore}%</p>
          <p className="text-sm text-gray-500 mt-1">Average pronunciation score</p>
          <div className="flex gap-3 justify-center mt-4">
            <button onClick={() => { setCurrentTurn(0); setResults([]); dialogScoreSavedRef.current = false; }} className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">
              Try Again
            </button>
            <button onClick={() => navigate('/conversations')} className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-300">
              Back to List
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

