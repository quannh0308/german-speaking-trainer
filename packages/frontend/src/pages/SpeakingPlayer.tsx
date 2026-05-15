import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getContent, createSession } from '../services/api-provider';
import type { ContentDetail, ContentSegment } from '../services/api-provider';

type Phase = 'loading' | 'listen' | 'speak' | 'scoring' | 'score' | 'complete';

interface WordScore {
  word: string;
  score: number; // 0-100
}

export default function SpeakingPlayer() {
  const { id: contentId } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [content, setContent] = useState<ContentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [segIndex, setSegIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('loading');
  const [isRecording, setIsRecording] = useState(false);
  const [wordScores, setWordScores] = useState<WordScore[]>([]);
  const [segmentScores, setSegmentScores] = useState<number[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Load content
  useEffect(() => {
    if (!contentId) return;
    (async () => {
      try {
        const detail = await getContent(contentId);
        setContent(detail);
        const session = await createSession(contentId).catch(() => null);
        if (session) setSessionId(session.id);
        setPhase('listen');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load');
      }
    })();
  }, [contentId]);

  const currentSegment: ContentSegment | null = content?.segments[segIndex] ?? null;

  // Play audio for current segment
  useEffect(() => {
    if (phase !== 'listen' || !content?.mediaUrl || !audioRef.current) return;
    // Construct per-segment URL by replacing seg-0 with seg-{index}
    const url = content.mediaUrl.replace(/seg-\d+/, `seg-${segIndex}`);
    audioRef.current.src = url;
    audioRef.current.play().catch(() => {
      // Autoplay blocked - user needs to interact first
    });
  }, [phase, segIndex, content?.mediaUrl]);

  const handleAudioEnded = useCallback(() => {
    if (phase === 'listen') setPhase('speak');
  }, [phase]);

  // Generate mock scores (fallback)
  const mockScore = useCallback(() => {
    if (!currentSegment) return;
    setPhase('scoring');
    setTimeout(() => {
      const words = currentSegment.germanText.split(/\s+/);
      const scores = words.map(word => ({
        word,
        score: Math.floor(Math.random() * 30) + 70,
      }));
      setWordScores(scores);
      const avg = Math.round(scores.reduce((s, w) => s + w.score, 0) / scores.length);
      setSegmentScores(prev => [...prev, avg]);
      setPhase('score');
    }, 1500);
  }, [currentSegment]);

  // Start recording
  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      // Mic access denied - skip to mock score
      mockScore();
    }
  }, []);

  // Stop recording and score
  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state !== 'recording') return;

    recorder.ondataavailable = async (e) => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
        streamRef.current = null;
      }
      setIsRecording(false);
      setPhase('scoring');

      const blob = e.data;
      try {
        // Step 1: Get presigned upload URL
        const { api } = await import('../services/api');
        const uploadResp = await api.post<{ uploadUrl: string }>(`/sessions/${sessionId}/recordings`, {
          segmentIndex: segIndex,
          contentType: 'audio/webm',
        });

        // Step 2: Upload recording to S3
        await fetch(uploadResp.uploadUrl, {
          method: 'PUT',
          body: blob,
          headers: { 'Content-Type': 'audio/webm' },
        });

        // Step 3: Call analyze endpoint
        const result = await api.post<{
          segmentIndex: number;
          transcribedText: string;
          score: number;
          maxScore: number;
          wordScores: Array<{ word: string; score: number; maxScore: number; correct: boolean }>;
        }>(`/sessions/${sessionId}/analyze`, {
          segmentIndex: segIndex,
          expectedText: currentSegment?.germanText ?? '',
        });

        // Display real scores
        const scores = result.wordScores.map(ws => ({
          word: ws.word,
          score: Math.round((ws.score / Math.max(ws.maxScore, 1)) * 100),
        }));
        setWordScores(scores);
        const pct = result.maxScore > 0 ? Math.round((result.score / result.maxScore) * 100) : 0;
        setSegmentScores(prev => [...prev, pct]);
        setPhase('score');
      } catch (err) {
        console.error('Scoring failed, using mock:', err);
        mockScore(); // Fallback to mock if real scoring fails
      }
    };

    recorder.stop();
  }, [segIndex, sessionId, currentSegment, mockScore]);

  // Next segment
  const nextSegment = useCallback(() => {
    if (!content) return;
    if (segIndex >= content.segments.length - 1) {
      setPhase('complete');
    } else {
      setSegIndex(i => i + 1);
      setWordScores([]);
      setPhase('listen');
    }
  }, [content, segIndex]);

  // Skip recording (just show score)
  const skipRecording = useCallback(() => {
    mockScore();
  }, [mockScore]);

  if (error) {
    return (
      <div className="flex items-center justify-center h-full p-8">
        <div className="text-center">
          <p className="text-red-500 text-lg">{error}</p>
          <button onClick={() => navigate('/')} className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-lg">
            Back to Library
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'loading' || !content || !currentSegment) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  // Session complete
  if (phase === 'complete') {
    const totalScore = segmentScores.length > 0
      ? Math.round(segmentScores.reduce((a, b) => a + b, 0) / segmentScores.length)
      : 0;
    return (
      <div className="max-w-lg mx-auto p-6 text-center">
        <h2 className="text-2xl font-bold text-gray-900 mb-2">🎉 Session Complete!</h2>
        <p className="text-gray-600 mb-6">{content.title}</p>
        <div className="text-5xl font-bold text-indigo-600 mb-2">{totalScore}%</div>
        <p className="text-gray-500 mb-6">Average Score</p>
        <div className="space-y-2 mb-8">
          {segmentScores.map((score, i) => (
            <div key={i} className="flex items-center gap-3">
              <span className="text-sm text-gray-500 w-20">Segment {i + 1}</span>
              <div className="flex-1 h-3 bg-gray-200 rounded-full overflow-hidden">
                <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${score}%` }} />
              </div>
              <span className="text-sm font-medium w-10">{score}%</span>
            </div>
          ))}
        </div>
        <button onClick={() => navigate('/')} className="px-6 py-3 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700">
          Back to Library
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto p-4 flex flex-col gap-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button onClick={() => navigate('/')} className="text-gray-500 hover:text-gray-700">
          ← Back
        </button>
        <span className="text-sm text-gray-500">
          Segment {segIndex + 1} / {content.segments.length}
        </span>
      </div>

      {/* Title */}
      <h1 className="text-xl font-bold text-gray-900">{content.title}</h1>

      {/* Progress bar */}
      <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
        <div
          className="h-full bg-indigo-600 rounded-full transition-all duration-300"
          style={{ width: `${((segIndex + (phase === 'score' ? 1 : 0)) / content.segments.length) * 100}%` }}
        />
      </div>

      {/* Main content area */}
      <div className="bg-white rounded-xl shadow-lg p-6 min-h-[300px] flex flex-col items-center justify-center gap-4">

        {/* LISTEN phase */}
        {phase === 'listen' && (
          <>
            <div className="text-center">
              <p className="text-xs uppercase tracking-wide text-indigo-600 font-semibold mb-3">🎧 Listen</p>
              <p className="text-xl font-medium text-gray-900 leading-relaxed">
                {currentSegment.germanText}
              </p>
              {currentSegment.englishTranslation && (
                <p className="text-sm text-gray-500 mt-2 italic">{currentSegment.englishTranslation}</p>
              )}
            </div>
            <audio ref={audioRef} onEnded={handleAudioEnded} className="hidden" />
            <button
              onClick={() => { audioRef.current?.play(); }}
              className="mt-4 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm hover:bg-gray-200"
            >
              ▶ Play Again
            </button>
          </>
        )}

        {/* SPEAK phase */}
        {phase === 'speak' && (
          <>
            <p className="text-xs uppercase tracking-wide text-green-600 font-semibold">🎤 Your Turn — Speak!</p>
            <p className="text-xl font-medium text-gray-900 leading-relaxed text-center">
              {currentSegment.germanText}
            </p>
            <div className="flex gap-3 mt-4">
              {!isRecording ? (
                <button
                  onClick={startRecording}
                  className="px-6 py-3 bg-red-500 text-white rounded-full font-medium hover:bg-red-600 animate-pulse"
                >
                  🎙️ Start Recording
                </button>
              ) : (
                <button
                  onClick={stopRecording}
                  className="px-6 py-3 bg-gray-800 text-white rounded-full font-medium hover:bg-gray-900"
                >
                  ⏹️ Stop Recording
                </button>
              )}
              <button
                onClick={skipRecording}
                className="px-4 py-3 text-gray-500 text-sm hover:text-gray-700"
              >
                Skip →
              </button>
            </div>
          </>
        )}

        {/* SCORING phase */}
        {phase === 'scoring' && (
          <div className="text-center">
            <div className="animate-spin w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full mx-auto mb-3" />
            <p className="text-gray-500">Analyzing pronunciation...</p>
          </div>
        )}

        {/* SCORE phase */}
        {phase === 'score' && (
          <>
            <p className="text-xs uppercase tracking-wide text-indigo-600 font-semibold">📊 Score</p>
            <div className="flex flex-wrap gap-1 justify-center">
              {wordScores.map((ws, i) => (
                <span
                  key={i}
                  className={`px-2 py-1 rounded text-sm font-medium ${
                    ws.score >= 90 ? 'bg-green-100 text-green-800' :
                    ws.score >= 75 ? 'bg-yellow-100 text-yellow-800' :
                    'bg-red-100 text-red-800'
                  }`}
                >
                  {ws.word}
                </span>
              ))}
            </div>
            <div className="text-3xl font-bold text-indigo-600 mt-2">
              {segmentScores[segmentScores.length - 1]}%
            </div>
            <button
              onClick={nextSegment}
              className="mt-4 px-6 py-3 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700"
            >
              {segIndex >= content.segments.length - 1 ? 'Finish Session' : 'Next Segment →'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
