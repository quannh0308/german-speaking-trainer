import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useStreak } from '../hooks/useStreak';
import { useXP } from '../hooks/useXP';
import { getContent, createSession } from '../services/api-provider';
import type { ContentDetail, ContentSegment, WordScore as SharedWordScore } from '@german-trainer/shared';
import { useVocabularyBank } from '../hooks/useVocabularyBank';
import GrammarReview from '../components/player/GrammarReview';
import PracticeDrills from '../components/player/PracticeDrills';
import DictationMode from '../components/DictationMode';
import { saveActivityScore } from '../services/activity-scores';

export function toPlayerWordScore(ws: SharedWordScore): WordScore {
  return {
    word: ws.expected,
    score: Math.round(ws.score * 100),
    feedback: ws.feedback,
    spoken: ws.spoken,
    expectedIpa: ws.expectedIpa,
    heardIpa: ws.heardIpa,
    phonemes: ws.phonemes?.map(p => ({ phoneme: p.phoneme, score: Math.round(p.score * 100), status: p.status, heard: p.heard })),
  };
}

function normalizeWord(word: string): string {
  return word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function phonemeHint(p: { phoneme: string; score: number; status?: string; heard?: string }): string {
  if (p.status === 'missing') return `/${p.phoneme}/ was not heard`;
  if (p.status === 'wrong') return `/${p.phoneme}/ sounded like /${p.heard}/`;
  if (p.status === 'close') return `/${p.phoneme}/ was close (/${p.heard}/)`;
  if (p.status === 'length') return `/${p.phoneme}/ too long or too short`;
  return `/${p.phoneme}/ ${p.score}%`;
}

type Phase = 'loading' | 'listen' | 'speak' | 'scoring' | 'score' | 'grammar-review' | 'drills' | 'complete';

interface WordScore {
  word: string;
  score: number; // 0-100
  feedback?: string;
  spoken?: string;
  expectedIpa?: string;
  heardIpa?: string;
  phonemes?: Array<{ phoneme: string; score: number; status?: string; heard?: string }>;
}

// Points per difficulty
const DIFFICULTY_POINTS: Record<string, number> = {
  beginner: 15,
  intermediate: 40,
  advanced: 80,
};

export default function SpeakingPlayer() {
  const { id: contentId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { recordActivity } = useStreak();
  const { addXP } = useXP();
  const { addWordsFromContent } = useVocabularyBank();

  const [content, setContent] = useState<ContentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [segIndex, setSegIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('loading');
  const [isRecording, setIsRecording] = useState(false);
  const [wordScores, setWordScores] = useState<WordScore[]>([]);
  const [segmentScores, setSegmentScores] = useState<number[]>([]); // percentage per segment
  const [sessionId, setSessionId] = useState<string | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const [scoringMethod, setScoringMethod] = useState<string>('');
  const [selectedWord, setSelectedWord] = useState<{ word: string; index: number } | null>(null);
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);

  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [drillScore, setDrillScore] = useState<{ total: number; max: number } | null>(null);
  const [instantScore, setInstantScore] = useState<number | null>(null); // % from the most recent attempt (current segment)
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [dictationMode, setDictationMode] = useState(false);

  const audioRef = useRef<HTMLAudioElement>(null);
  const myAudioRef = useRef<HTMLAudioElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Load content + previous scores
  useEffect(() => {
    if (!contentId) return;
    (async () => {
      try {
        const detail = await getContent(contentId);
        setContent(detail);
        const session = await createSession(contentId).catch(() => null);
        if (session) { setSessionId(session.id); sessionIdRef.current = session.id; }

        // Load previous scores for this content
        try {
          const { api } = await import('../services/api');
          const result = await api.get<{ progress: Record<string, { totalScore: number; maxScore: number; segmentsCompleted: number }> }>('/scores');
          const contentProgress = result.progress?.[contentId];
          if (contentProgress && contentProgress.segmentsCompleted > 0) {
            // Pre-fill segment scores (estimate per-segment from total)
            const avgPct = contentProgress.maxScore > 0
              ? Math.round((contentProgress.totalScore / contentProgress.maxScore) * 100) : 0;
            const filled = Array.from({ length: contentProgress.segmentsCompleted }, () => avgPct);
            setSegmentScores(filled);
            // Start from first incomplete segment
            const startSeg = Math.min(contentProgress.segmentsCompleted, detail.segments.length - 1);
            setSegIndex(startSeg);
          }
        } catch { /* no previous scores, start fresh */ }

        setPhase('listen');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load');
      }
    })();
  }, [contentId]);

  const currentSegment: ContentSegment | null = content?.segments[segIndex] ?? null;
  const maxPoints = DIFFICULTY_POINTS[content?.difficulty ?? 'beginner'] ?? 15;

  // Warm the browser cache with the next sentence's audio and scene image, so Next is instant.
  useEffect(() => {
    const next = content?.segments[segIndex + 1] as (ContentSegment & { audioUrl?: string }) | undefined;
    if (!next) return;
    if (next.audioUrl) {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.src = next.audioUrl;
    }
    if (next.imageUrl) new Image().src = next.imageUrl;
  }, [content, segIndex]);

  // Fallback: use browser TTS when audio file is unavailable
  const playTTSFallback = useCallback(() => {
    if (!currentSegment || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(currentSegment.germanText);
    utterance.lang = 'de-DE';
    utterance.rate = 0.8;
    utterance.onend = () => {
      if (phase === 'listen') setPhase('speak');
    };
    speechSynthesis.speak(utterance);
  }, [currentSegment, phase]);

  // Play audio for current segment
  const playSegmentAudio = useCallback(() => {
    if (!currentSegment) return;
    const url = (currentSegment as any).audioUrl || content?.mediaUrl;

    // No audio URL at all — use TTS fallback
    if (!url) {
      playTTSFallback();
      return;
    }

    const el = audioRef.current;
    if (!el) { playTTSFallback(); return; }
    setAutoplayBlocked(false);

    const doPlay = () => {
      el.currentTime = 0;
      el.play().then(() => {
        setAutoplayBlocked(false);
      }).catch(() => {
        // Autoplay blocked by browser (iOS requires user gesture)
        setAutoplayBlocked(true);
      });
    };

    // Handle audio load errors (e.g. file doesn't exist in S3)
    const handleError = () => {
      el.removeEventListener('error', handleError);
      playTTSFallback();
    };

    if (el.src === url || el.src === new URL(url, window.location.href).href) {
      // Same source, just replay
      doPlay();
    } else {
      el.src = url;
      el.removeEventListener('error', handleError);
      el.addEventListener('error', handleError, { once: true });
      el.addEventListener('canplaythrough', doPlay, { once: true });
      el.load();
    }
  }, [currentSegment, content?.mediaUrl, playTTSFallback]);

  useEffect(() => {
    if (phase === 'listen') playSegmentAudio();
  }, [phase, playSegmentAudio]);

  const handleAudioEnded = useCallback(() => {
    if (phase === 'listen') setPhase('speak');
  }, [phase]);

  // Scoring failed — do NOT fabricate a score. Surface the real error so the
  // displayed number always reflects an actual attempt.
  const scoreFailed = useCallback((reason: string) => {
    setWordScores([]);
    setInstantScore(null);
    setScoreError(reason);
    setPhase('score');
  }, []);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')
        ? 'audio/ogg;codecs=opus'
        : 'audio/webm;codecs=opus';
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setScoringMethod('mic blocked');
      scoreFailed('Microphone unavailable. Allow mic access and try again.');
    }
  }, [scoreFailed]);

  // Stop recording and score via backend (SageMaker/Transcribe)
  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state !== 'recording') return;

    recorder.ondataavailable = (e) => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
        streamRef.current = null;
      }
      setIsRecording(false);
      setPhase('scoring');

      const blob = e.data;
      if (recordingUrl) URL.revokeObjectURL(recordingUrl);
      setRecordingUrl(URL.createObjectURL(blob));

      // Always use backend scoring (SageMaker/Transcribe)
      (async () => {
        try {
          const { api } = await import('../services/api');
          let sid = sessionIdRef.current;
          console.log('[Scoring] sessionId:', sid, 'contentId:', contentId);
          if (!sid && contentId) {
            const sess = await createSession(contentId).catch((e) => { console.error('[Scoring] createSession failed:', e); return null; });
            if (sess) { sid = sess.id; setSessionId(sess.id); sessionIdRef.current = sess.id; }
          }
          if (!sid) { setScoringMethod('no session'); scoreFailed('Could not start a scoring session. Check your connection and try again.'); return; }

          console.log('[Scoring] Uploading...');
          const recordingType = blob.type || 'audio/webm';
          const uploadResp = await api.post<{ uploadUrl: string }>(`/sessions/${sid}/recordings`, { segmentIndex: segIndex, contentType: recordingType });
          console.log('[Scoring] Got upload URL, uploading to S3...');
          const putResult = await fetch(uploadResp.uploadUrl, { method: 'PUT', body: blob, headers: { 'Content-Type': recordingType } });
          if (!putResult.ok) throw new Error(`S3 upload failed: ${putResult.status}`);
          console.log('[Scoring] Upload done, analyzing...');
          const result = await api.post<{ score: number; maxScore: number; wordScores: SharedWordScore[]; scoringMethod?: string }>(`/sessions/${sid}/analyze`, { segmentIndex: segIndex, expectedText: currentSegment?.germanText ?? '' });
          const scores = result.wordScores.map(toPlayerWordScore);
          setWordScores(scores);
          setScoringMethod(result.scoringMethod || 'backend');
          const pct = result.maxScore > 0 ? Math.round((result.score / result.maxScore) * 100) : 0;
          setScoreError(null);
          setInstantScore(pct); // this attempt's score (may be lower than the recorded best)
          setSegmentScores(prev => { const n = [...prev]; n[segIndex] = Math.max(n[segIndex] ?? 0, pct); return n; }); // keep only the highest
          setPhase('score');
        } catch (err) {
          console.error('[Scoring] Backend failed:', err);
          const msg = (err instanceof Error ? err.message : String(err)).substring(0, 80);
          setScoringMethod('error');
          scoreFailed(`Scoring failed: ${msg}`);
        }
      })();
    };

    recorder.stop();
  }, [segIndex, sessionId, contentId, currentSegment, scoreFailed, recordingUrl]);

  // Next segment
  const nextSegment = useCallback(() => {
    if (!content) return;
    // Accumulate vocabulary from completed segment
    if (contentId && currentSegment?.words) {
      addWordsFromContent(contentId, currentSegment.words.map(w => ({ german: w.german, english: w.english })));
    }
    if (segIndex >= content.segments.length - 1) {
      recordActivity("speaking");
      addXP(15, "speaking");
      setPhase('grammar-review');
    } else {
      setSegIndex(i => i + 1);
      setWordScores([]);
      setSelectedWord(null);
      setWordTranslation(null);
      setRecordingUrl(null);
      setScoringMethod('backend');
      setInstantScore(null);
      setScoreError(null);
      setPhase('listen');
    }
  }, [content, segIndex, contentId, currentSegment, addWordsFromContent]);

  // Re-record (try again)
  const tryAgain = useCallback(() => {
    setWordScores([]);
    setScoringMethod('backend');
    setInstantScore(null);
    setScoreError(null);
    setPhase('speak');
  }, []);

  // Word click handler — TTS + translation
  const [wordTranslation, setWordTranslation] = useState<string | null>(null);

  const handleWordClick = useCallback(async (word: string, index: number) => {
    setSelectedWord({ word, index });
    setWordTranslation(null);

    // iOS requires Audio to be created & play() called within user gesture.
    // Create a silent audio element NOW (synchronous), then swap src when TTS resolves.
    const audio = new Audio();
    // Unlock iOS audio context with a silent play in the gesture stack
    audio.play().catch(() => {});

    // Try API-based TTS (Polly — reliable on all browsers)
    try {
      const { getTTS } = await import('../services/api-provider');
      const { audioUrl } = await getTTS(word);
      audio.src = audioUrl;
      audio.play().catch(() => {});
    } catch {
      // Fallback: browser speechSynthesis
      if ('speechSynthesis' in window) {
        speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(word);
        utterance.lang = 'de-DE';
        utterance.rate = 0.8;
        speechSynthesis.speak(utterance);
      }
    }

    // Fetch translation
    try {
      const { translate } = await import('../services/api-provider');
      const result = await translate(word);
      const parts = [result.translation];
      if (result.ipa) parts.unshift(`/${result.ipa}/`);
      if (result.partOfSpeech) parts.push(`(${result.partOfSpeech})`);
      setWordTranslation(parts.join(' '));
      // Enrich vocabulary bank with Bedrock-quality translation
      if (result.translation && result.translation !== word) {
        const vocabRaw = localStorage.getItem('vocabulary_bank');
        if (vocabRaw) {
          const vocab = JSON.parse(vocabRaw);
          const match = vocab.find((w: any) => w.german.toLowerCase() === word.toLowerCase());
          if (match && (!match.english || match.english === '?')) {
            match.english = result.translation;
            if (result.ipa) match.ipa = result.ipa;
            localStorage.setItem('vocabulary_bank', JSON.stringify(vocab));
          }
        }
      }
    } catch (err) {
      console.error('[Translate] Failed:', err);
      setWordTranslation('(translation unavailable)');
    }
  }, []);

  // --- RENDER ---

  if (error) {
    return (
      <div className="flex items-center justify-center h-full p-8">
        <div className="text-center">
          <p className="text-danger text-lg">{error}</p>
          <button onClick={() => navigate('/')} className="mt-4 px-4 py-2 bg-accent text-accent-fg rounded-lg">Back to Library</button>
        </div>
      </div>
    );
  }

  if (phase === 'loading' || !content || !currentSegment) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin w-8 h-8 border-4 border-accent border-t-transparent rounded-full" />
      </div>
    );
  }

  // Grammar Review phase
  if (phase === 'grammar-review') {
    return <GrammarReview contentId={contentId!} onContinue={() => setPhase('drills')} />;
  }

  // Practice Drills phase
  if (phase === 'drills') {
    return <PracticeDrills contentId={contentId!} onComplete={(total, max) => { setDrillScore({ total, max }); saveActivityScore('speaking', segmentScores.reduce((sum, pct) => sum + Math.round(maxPoints * ((pct ?? 0) / 100)), 0), content.segments.length * maxPoints, { contentId, segmentCount: content.segments.length }); setPhase('complete'); }} />;
  }

  // Session complete
  if (phase === 'complete') {
    const totalPct = segmentScores.length > 0
      ? Math.round(segmentScores.reduce((a, b) => a + (b ?? 0), 0) / segmentScores.length)
      : 0;
    const totalPoints = segmentScores.reduce((sum, pct) => sum + Math.round(maxPoints * ((pct ?? 0) / 100)), 0);
    const maxTotalPoints = content.segments.length * maxPoints;

    return (
      <div className="max-w-lg mx-auto p-6 text-center">
        <h2 className="text-2xl font-bold text-fg  mb-2">🎉 Lesson Complete!</h2>
        <p className="text-fg-muted  mb-4">{content.title}</p>

        {/* Speaking Score */}
        <div className="mb-4">
          <p className="text-sm text-fg-subtle  uppercase tracking-wide">🎤 Speaking</p>
          <div className="text-3xl font-bold text-accent">{totalPoints} / {maxTotalPoints} pts</div>
          <p className="text-fg-subtle text-sm">({totalPct}% accuracy)</p>
        </div>

        {/* Drill Score */}
        {drillScore && drillScore.max > 0 && (
          <div className="mb-6">
            <p className="text-sm text-fg-subtle  uppercase tracking-wide">🏋️ Drills</p>
            <div className="text-3xl font-bold text-success">{drillScore.total} / {drillScore.max} pts</div>
            <p className="text-fg-subtle text-sm">({Math.round((drillScore.total / drillScore.max) * 100)}%)</p>
          </div>
        )}

        <div className="space-y-2 mb-8">
          {segmentScores.map((pct, i) => {
            const pts = Math.round(maxPoints * ((pct ?? 0) / 100));
            return (
              <div key={i} className="flex items-center gap-3">
                <span className="text-sm text-fg-subtle w-20">Phrase {i + 1}</span>
                <div className="flex-1 h-3 bg-surface-3  rounded-full overflow-hidden">
                  <div className="h-full bg-accent rounded-full" style={{ width: `${pct ?? 0}%` }} />
                </div>
                <span className="text-sm font-medium w-20 text-fg-muted ">{pts}/{maxPoints}</span>
              </div>
            );
          })}
        </div>
        <button onClick={() => navigate('/')} className="px-6 py-3 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-strong">Back to Library</button>
      </div>
    );
  }

  // Render clickable words
  const renderWords = (text: string, scores?: WordScore[]) => {
    const words = text.split(/\s+/);
    return words.map((word, i) => {
      const ws = scores?.[i];
      let colorClass = 'bg-surface-2 hover:bg-surface-3 text-fg';
      if (ws) {
        colorClass = ws.score >= 90 ? 'bg-success-soft text-success-strong hover:bg-success-soft'
          : ws.score >= 75 ? 'bg-warning-soft text-warning-strong hover:bg-warning-soft'
          : 'bg-danger-soft text-danger-strong hover:bg-danger-soft';
      }
      return (
        <button
          key={i}
          onClick={() => handleWordClick(word, i)}
          className={`px-1.5 py-0.5 rounded text-base font-medium transition-colors ${colorClass} ${selectedWord?.index === i ? 'ring-2 ring-accent' : ''}`}
        >
          {word}
          {ws && <span className="text-xs ml-0.5 opacity-60">{ws.score}%</span>}
        </button>
      );
    });
  };

  const segPoints = segmentScores[segIndex] != null
    ? Math.round(maxPoints * (segmentScores[segIndex] / 100))
    : null;

  return (
    <div className="max-w-2xl mx-auto p-4 flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button onClick={() => navigate('/')} className="text-fg-subtle hover:text-fg-muted text-sm">← Back</button>
        <span className="text-sm text-fg-subtle">Segment {segIndex + 1} / {content.segments.length}</span>
        {segPoints != null && <span className="text-sm font-medium text-accent">{segPoints}/{maxPoints} pts</span>}
      </div>

      {/* Title + Segment Nav + Progress */}
      <h1 className="text-xl font-bold text-fg">{content.title}</h1>

      {/* Dictation Mode Toggle */}
      <label className="flex items-center gap-2 cursor-pointer self-start">
        <span className="text-sm text-fg-muted">✍️ Dictation Mode</span>
        <div className="relative">
          <input type="checkbox" checked={dictationMode} onChange={e => setDictationMode(e.target.checked)} className="sr-only" />
          <div className={`w-10 h-5 rounded-full transition-colors ${dictationMode ? 'bg-accent' : 'bg-border-strong'}`} />
          <div className={`absolute top-0.5 left-0.5 w-4 h-4 bg-surface rounded-full transition-transform ${dictationMode ? 'translate-x-5' : ''}`} />
        </div>
      </label>

      <div className="flex items-center gap-2">
        <button
          onClick={() => { setSegIndex(i => i - 1); setWordScores([]); setSelectedWord(null); setWordTranslation(null); setRecordingUrl(null); setInstantScore(null); setScoreError(null); setPhase('listen'); }}
          disabled={segIndex === 0}
          className="px-3 py-1.5 text-sm rounded-lg border border-border-strong  text-fg-muted  disabled:opacity-30 disabled:cursor-not-allowed hover:bg-surface-2 "
        >← Prev</button>
        <div className="flex-1 h-2 bg-surface-3 rounded-full overflow-hidden">
          <div className="h-full bg-accent rounded-full transition-all" style={{ width: `${((segIndex + (phase === 'score' ? 1 : 0)) / content.segments.length) * 100}%` }} />
        </div>
        <button
          onClick={nextSegment}
          disabled={segIndex >= content.segments.length - 1}
          className="px-3 py-1.5 text-sm rounded-lg border border-border-strong  text-fg-muted  disabled:opacity-30 disabled:cursor-not-allowed hover:bg-surface-2 "
        >Next →</button>
      </div>

      {/* Main card */}
      <div className="bg-surface rounded-xl shadow-lg p-6 min-h-[280px] flex flex-col items-center justify-center gap-4">
        <audio ref={audioRef} onEnded={handleAudioEnded} onError={playTTSFallback} className="hidden" />
        <audio ref={myAudioRef} className="hidden" />

        {(currentSegment.imageUrl || content.videoUrl || content.coverImageUrl) && (
          <div className="w-full max-h-56 aspect-video overflow-hidden rounded-lg bg-gray-900">
            {currentSegment.imageUrl ? (
              <img
                key={segIndex}
                src={currentSegment.imageUrl}
                alt=""
                className="scene-image w-full h-full object-cover"
              />
            ) : content.videoUrl ? (
              <video
                src={content.videoUrl}
                poster={content.coverImageUrl || undefined}
                autoPlay
                muted
                loop
                playsInline
                className="w-full h-full object-cover"
              />
            ) : (
              <img src={content.coverImageUrl} alt="" className="w-full h-full object-cover" />
            )}
          </div>
        )}

        {dictationMode ? (
          <DictationMode
            germanText={currentSegment.germanText}
            audioUrl={(currentSegment as any).audioUrl || content?.mediaUrl}
            onScore={(pct) => {
              setSegmentScores(prev => { const n = [...prev]; n[segIndex] = Math.max(n[segIndex] ?? 0, pct); return n; });
            }}
          />
        ) : (
        <>
        {/* LISTEN */}
        {phase === 'listen' && (
          <>
            <p className="text-xs uppercase tracking-wide text-accent font-semibold">🎧 Listen</p>
            <div className="flex flex-wrap gap-1 justify-center">{renderWords(currentSegment.germanText)}</div>
            {autoplayBlocked && (
              <button onClick={playSegmentAudio} className="mt-3 px-5 py-3 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-strong animate-pulse">
                ▶️ Tap to Play
              </button>
            )}
            <div className="flex gap-3 mt-3">
              <button onClick={playSegmentAudio} className="px-4 py-2 bg-surface-2 text-fg-muted rounded-lg text-sm hover:bg-surface-3">
                🔊 Listen Again
              </button>
              <button onClick={() => setPhase('speak')} className="px-4 py-2 bg-success-soft text-success-strong rounded-lg text-sm hover:bg-success-soft border border-success">
                ⏭️ Skip to Speak
              </button>
            </div>
          </>
        )}

        {/* SPEAK */}
        {phase === 'speak' && (
          <>
            <p className="text-xs uppercase tracking-wide text-success font-semibold">🎤 Your Turn</p>
            <div className="flex flex-wrap gap-1 justify-center">{renderWords(currentSegment.germanText)}</div>
            <div className="flex gap-3 mt-3">
              {!isRecording ? (
                <button onClick={startRecording} className="px-5 py-2.5 bg-danger text-white rounded-full font-medium hover:bg-danger animate-pulse">
                  🎙️ Record
                </button>
              ) : (
                <button onClick={stopRecording} className="px-5 py-2.5 bg-gray-800 text-white rounded-full font-medium hover:bg-gray-900">
                  ⏹️ Stop
                </button>
              )}
              <button onClick={playSegmentAudio} className="px-3 py-2.5 text-fg-subtle text-sm hover:text-fg-muted">🔊 Listen Again</button>
            </div>
          </>
        )}

        {/* SCORING */}
        {phase === 'scoring' && (
          <div className="text-center">
            <div className="animate-spin w-8 h-8 border-4 border-accent border-t-transparent rounded-full mx-auto mb-3" />
            <p className="text-fg-subtle">Analyzing pronunciation...</p>
          </div>
        )}

        {/* SCORE */}
        {phase === 'score' && (
          <>
            <div className="flex items-center gap-2">
              <p className="text-xs uppercase tracking-wide text-accent font-semibold">📊 Score</p>
              {scoringMethod && <span className={`text-xs px-2 py-0.5 rounded ${
                (scoringMethod === 'error' || scoringMethod === 'mic blocked' || scoringMethod === 'no session') ? 'bg-danger-soft text-danger-strong' :
                scoringMethod === 'browser' ? 'bg-info-soft text-info-strong' :
                'bg-success-soft text-success-strong'
              }`}>{scoringMethod}</span>}
            </div>
            <div className="flex flex-wrap gap-1 justify-center">{renderWords(currentSegment.germanText, wordScores)}</div>
            {selectedWord && (
              <div className="bg-surface-2 rounded-lg p-3 text-sm text-center space-y-2">
                <div>
                  <span className="font-bold text-base">{selectedWord.word}</span>
                  {(() => {
                    const ws = wordScores.find((_, i) => i === selectedWord.index);
                    if (!ws) return null;
                    return (
                      <>
                        {ws.spoken && normalizeWord(ws.spoken) !== normalizeWord(ws.word) && <span className="text-danger ml-2">You said: "{ws.spoken}"</span>}
                        {ws.feedback && <span className="text-fg-subtle ml-2">— {ws.feedback}</span>}
                      </>
                    );
                  })()}
                </div>
                {/* Phoneme breakdown */}
                {(() => {
                  const ws = wordScores.find((_, i) => i === selectedWord.index);
                  if (!ws?.phonemes?.length) return null;
                  return (
                    <div className="pt-1 border-t border-border space-y-1">
                      {ws.expectedIpa && (
                        <p className="text-xs text-fg-subtle font-mono">
                          target /{ws.expectedIpa}/{ws.heardIpa !== undefined && <> · heard /{ws.heardIpa || '—'}/</>}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-1 justify-center">
                        {ws.phonemes.map((p, pi) => (
                          <span key={pi} title={phonemeHint(p)} className={`px-1.5 py-0.5 rounded text-xs font-mono ${
                            p.score >= 80 ? 'bg-success-soft text-success-strong' :
                            p.score >= 50 ? 'bg-warning-soft text-warning-strong' :
                            'bg-danger-soft text-danger-strong'
                          } ${p.status === 'missing' ? 'line-through' : ''}`}>
                            /{p.phoneme}/{p.status === 'wrong' || p.status === 'close' ? ` → /${p.heard}/` : ''}{p.status === 'missing' ? ' missing' : ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                <button
                  onClick={() => { if ('speechSynthesis' in window) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(selectedWord.word); u.lang = 'de-DE'; u.rate = 0.7; speechSynthesis.speak(u); }}}
                  className="px-3 py-1 bg-success-soft text-success-strong rounded text-xs hover:bg-success-soft border border-success"
                >
                  🔊 Hear correct pronunciation
                </button>
              </div>
            )}
            {scoreError ? (
              <div className="mt-2 px-4 py-3 bg-danger-soft border border-danger rounded-lg text-center">
                <p className="text-danger-strong font-medium">⚠️ No score recorded</p>
                <p className="text-danger text-sm mt-1">{scoreError}</p>
              </div>
            ) : (() => {
              const best = segmentScores[segIndex] ?? null;
              const instant = instantScore ?? best ?? 0;
              const instantPts = Math.round(maxPoints * (instant / 100));
              const bestPts = best != null ? Math.round(maxPoints * (best / 100)) : instantPts;
              const isNewBest = best != null && instant >= best;
              return (
                <div className="flex flex-col items-center gap-1 mt-2">
                  {/* This attempt — the instant/current score */}
                  <div className="flex items-baseline gap-2">
                    <span className="text-xs uppercase tracking-wide text-fg-subtle">This attempt</span>
                    <span className="text-3xl font-bold text-accent">{instantPts}/{maxPoints} pts</span>
                    <span className="text-fg-subtle">({instant}%)</span>
                  </div>
                  {/* Recorded best — always shown alongside */}
                  <div className="flex items-baseline gap-2 text-sm">
                    <span className="uppercase tracking-wide text-fg-subtle">Best</span>
                    <span className="font-semibold text-fg-muted ">{bestPts}/{maxPoints} pts</span>
                    <span className="text-fg-subtle">({best ?? 0}%)</span>
                    {isNewBest && <span className="text-success font-medium">🎉 new best!</span>}
                  </div>
                </div>
              );
            })()}
            <div className="flex gap-3 mt-3">
              <button onClick={playSegmentAudio} className="px-3 py-2 bg-success-soft text-success-strong rounded-lg text-sm hover:bg-success-soft border border-success">
                🔊 Correct Sentence
              </button>
              {recordingUrl && (
                <button onClick={() => myAudioRef.current && (myAudioRef.current.src = recordingUrl, myAudioRef.current.play())} className="px-3 py-2 bg-warning-soft text-warning-strong rounded-lg text-sm hover:bg-warning-soft border border-warning">
                  🎧 My Sentence
                </button>
              )}
            </div>
            <div className="flex gap-3 mt-2">
              <button onClick={tryAgain} className="px-4 py-2 bg-surface-2 text-fg-muted rounded-lg text-sm hover:bg-surface-3">
                🔄 Try Again
              </button>
              <button onClick={nextSegment} className="px-5 py-2.5 bg-accent text-accent-fg rounded-lg font-medium hover:bg-accent-strong">
                {segIndex >= content.segments.length - 1 ? '🏆 Finish' : 'Next →'}
              </button>
            </div>
          </>
        )}
        </>
        )}
      </div>

      {/* Word translation popover */}
      {selectedWord && (
        <div className="bg-info-soft border-2 border-info rounded-lg p-4 text-center">
          <span className="font-bold text-info-strong text-xl">{selectedWord.word}</span>
          {wordTranslation ? (
            <span className="text-info-strong text-lg ml-3">→ {wordTranslation}</span>
          ) : (
            <span className="text-info ml-3 animate-pulse">loading translation...</span>
          )}
        </div>
      )}

      {/* Full segment translation (always visible) */}
      <div className="bg-surface-2 rounded-lg p-3 text-center text-sm text-fg-muted border border-border">
        <span className="text-xs uppercase text-fg-subtle block mb-1">📝 Segment Translation</span>
        {currentSegment.englishTranslation || '(no translation available)'}
      </div>
    </div>
  );
}
