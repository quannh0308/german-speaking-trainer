import { useState, useCallback, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getContent, createSession, analyzeRecording } from '../services/api-provider';
import type { ContentDetail, ContentSegment, ContentWord, AnalysisResult } from '../services/api-provider';
import type { RecordingAnalysisResult } from '../services/recording-flow';
import { useSessionStateMachine } from '../hooks/useSessionStateMachine';
import { useRecorder } from '../hooks/useRecorder';
import { useWordInteraction } from '../hooks/useWordInteraction';
import { useTranslation } from '../hooks/useTranslation';
import { useTTS } from '../hooks/useTTS';
import { useAutoPlayTTS } from '../hooks/useAutoPlayTTS';
import { useWordSelection } from '../hooks/useWordSelection';
import { usePopoverPosition } from '../hooks/usePopoverPosition';
import { useDismiss } from '../hooks/useDismiss';
import ContentPlayer from '../components/player/ContentPlayer';
import type { MediaPlayerHandle } from '../components/player/MediaPlayer';
import VideoOverlay from '../components/player/VideoOverlay';
import SubtitleText from '../components/player/SubtitleText';
import TranscriptPanel from '../components/player/TranscriptPanel';
import RecordingOverlay from '../components/player/RecordingOverlay';
import Waveform from '../components/player/Waveform';
import UploadProgress from '../components/player/UploadProgress';
import RecordingError from '../components/player/RecordingError';
import SegmentScore from '../components/player/SegmentScore';
import WordFeedbackList from '../components/player/WordFeedback';
import ScoreBreakdown from '../components/player/ScoreBreakdown';
import SessionControls from '../components/player/SessionControls';
import SessionComplete from '../components/player/SessionComplete';
import TranslationPopover from '../components/translation/TranslationPopover';
import ExercisePrompt from '../components/exercises/ExercisePrompt';
import { useExerciseGeneration } from '../hooks/useExerciseGeneration';
import { useKeyboardShortcuts, SHORTCUTS } from '../hooks/useKeyboardShortcuts';
import { saveSessionScore } from '../services/local-storage';
import type { RecordingFlowStep } from '../services/recording-flow';

export default function SpeakingPlayer() {
  const { id: contentId } = useParams<{ id: string }>();
  const navigate = useNavigate();

  // Content state
  const [content, setContent] = useState<ContentDetail | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Score tracking
  const [segmentScores, setSegmentScores] = useState<Map<number, RecordingAnalysisResult>>(new Map());
  const [showExercisePrompt, setShowExercisePrompt] = useState(false);

  // Recording flow state
  const [flowStep, setFlowStep] = useState<RecordingFlowStep>('getting-upload-url');
  const [uploadPercent, setUploadPercent] = useState(0);
  const [flowError, setFlowError] = useState<string | null>(null);

  // Playback speed (persisted)
  const [playbackSpeed, setPlaybackSpeed] = useState(() => {
    const saved = localStorage.getItem('playback_speed');
    return saved ? parseFloat(saved) : 1;
  });

  const handleSpeedChange = useCallback((speed: number) => {
    setPlaybackSpeed(speed);
    localStorage.setItem('playback_speed', String(speed));
    if (playerRef.current) {
      const el = document.querySelector('video, audio') as HTMLMediaElement | null;
      if (el) el.playbackRate = speed;
    }
  }, []);

  // State machine
  const sm = useSessionStateMachine({ totalSegments: content?.segments.length ?? 0 });

  // Media player ref
  const playerRef = useRef<MediaPlayerHandle>(null);

  // Recorder
  const recorder = useRecorder();

  // Word interaction (for subtitle overlay)
  const wordInteraction = useWordInteraction();

  // Translation popover
  const { translation, loading: translationLoading, error: translationError, fetchTranslation, clear: clearTranslation } = useTranslation();
  const { speak, loading: ttsLoading } = useTTS();
  const { position, updatePosition, clearPosition } = usePopoverPosition();
  const popoverRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Word selection for transcript panel
  const getSegmentWords = useCallback((segIdx: number) => content?.segments[segIdx]?.words ?? [], [content]);
  const wordSelection = useWordSelection(getSegmentWords);
  useAutoPlayTTS(wordSelection.selection, speak);

  // Dismiss popover
  useDismiss({
    enabled: wordInteraction.activeWord !== null,
    onDismiss: () => {
      wordInteraction.dismiss();
      clearTranslation();
      clearPosition();
    },
    popoverRef,
  });

  // Exercise generation
  const { generate: generateExercises, loading: exerciseLoading } = useExerciseGeneration(sessionId);

  // Keyboard shortcuts
  const { showHelp, setShowHelp } = useKeyboardShortcuts({
    onPlayPause: () => { if (sm.state === 'PLAYING') playerRef.current?.pause(); else if (sm.state === 'PAUSED_FOR_RECORDING') playerRef.current?.playSegment(); },
    onRecord: () => { if (sm.state === 'PAUSED_FOR_RECORDING') handleStartRecording(); else if (sm.state === 'RECORDING') handleStopRecording(); },
    onNextSegment: handleNextSegment,
    onPreviousSegment: () => { if (sm.currentSegmentIndex > 0) sm.replaySegment(); },
    onEscape: () => { wordInteraction.dismiss(); clearTranslation(); clearPosition(); },
  });

  // Load content and create session
  useEffect(() => {
    if (!contentId) return;
    let cancelled = false;

    (async () => {
      try {
        const detail = await getContent(contentId);
        if (cancelled) return;
        setContent(detail);

        const session = await createSession(contentId);
        if (cancelled) return;
        setSessionId(session.id);
        sm.startSession();
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load content');
      }
    })();

    return () => { cancelled = true; };
  }, [contentId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-play segment when state transitions to PLAYING
  useEffect(() => {
    if (sm.state === 'PLAYING' && playerRef.current) {
      playerRef.current.playSegment();
    }
  }, [sm.state, sm.currentSegmentIndex]);

  // Handle segment end from media player
  const handleSegmentEnd = useCallback(() => {
    sm.segmentEnded();
  }, [sm]);

  // Handle recording start
  const handleStartRecording = useCallback(() => {
    recorder.startRecording();
    sm.startRecording();
  }, [recorder, sm]);

  // Handle recording stop and submit
  const handleStopRecording = useCallback(async () => {
    recorder.stopRecording();
    sm.submitRecording();
    setFlowStep('analyzing');
    setFlowError(null);

    // Wait for blob to be available
    setTimeout(async () => {
      if (!sessionId || !content) return;
      const segment = content.segments[sm.currentSegmentIndex];
      try {
        const result = await analyzeRecording(sessionId, sm.currentSegmentIndex, segment.germanText);
        const analysisResult: RecordingAnalysisResult = {
          segmentIndex: result.segmentIndex,
          score: result.score,
          maxScore: result.maxScore,
          wordScores: result.wordScores,
          overallFeedback: result.overallFeedback,
        };
        setSegmentScores((prev) => new Map(prev).set(sm.currentSegmentIndex, analysisResult));
        setFlowStep('complete');
        sm.showScore();
      } catch (err) {
        setFlowError(err instanceof Error ? err.message : 'Analysis failed');
        setFlowStep('error');
      }
    }, 100);
  }, [recorder, sm, sessionId, content]);

  // Handle next segment from score view
  const handleNextSegment = useCallback(() => {
    sm.nextSegment();
  }, [sm]);

  // Handle re-record
  const handleReRecord = useCallback(() => {
    recorder.reset();
    sm.reRecord();
  }, [recorder, sm]);

  // Handle replay
  const handleReplay = useCallback(() => {
    sm.replaySegment();
  }, [sm]);

  // Handle session complete
  const handleFinish = useCallback(() => {
    // Persist score
    if (sessionId && contentId) {
      const totalScore = Array.from(segmentScores.values()).reduce((s, r) => s + r.score, 0);
      const totalMaxScore = Array.from(segmentScores.values()).reduce((s, r) => s + r.maxScore, 0);
      saveSessionScore({
        sessionId,
        contentId,
        totalScore,
        maxScore: totalMaxScore,
        completedAt: new Date().toISOString(),
      });
    }
    navigate('/');
  }, [sessionId, contentId, segmentScores, navigate]);

  const handleGenerateExercises = useCallback(() => {
    // Persist score first
    if (sessionId && contentId) {
      const totalScore = Array.from(segmentScores.values()).reduce((s, r) => s + r.score, 0);
      const totalMaxScore = Array.from(segmentScores.values()).reduce((s, r) => s + r.maxScore, 0);
      saveSessionScore({
        sessionId,
        contentId,
        totalScore,
        maxScore: totalMaxScore,
        completedAt: new Date().toISOString(),
      });
    }
    generateExercises();
  }, [sessionId, contentId, segmentScores, generateExercises]);

  // Word click handler for subtitle/transcript
  const handleSubtitleWordClick = useCallback((word: ContentWord, index: number) => {
    wordInteraction.handleWordClick(word, index);
    fetchTranslation(word.german);
    if (containerRef.current) {
      const wordEl = containerRef.current.querySelector(`[aria-label="German word: ${word.german}"]`) as HTMLElement;
      if (wordEl) updatePosition(wordEl, containerRef.current);
    }
  }, [wordInteraction, fetchTranslation, updatePosition]);

  const handleTranscriptWordClick = useCallback((word: ContentWord, wordIndex: number, _segmentIndex: number) => {
    wordInteraction.handleWordClick(word, wordIndex);
    fetchTranslation(word.german);
  }, [wordInteraction, fetchTranslation]);

  // Error/loading states
  if (error) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-red-500">{error}</p>
      </div>
    );
  }

  if (!content || sm.state === 'LOADING') {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  const currentSegment = content.segments[sm.currentSegmentIndex];
  const currentScore = segmentScores.get(sm.currentSegmentIndex);
  const totalScore = Array.from(segmentScores.values()).reduce((s, r) => s + r.score, 0);
  const totalMaxScore = Array.from(segmentScores.values()).reduce((s, r) => s + r.maxScore, 0);

  // Determine recording state for RecordingOverlay
  const recordingState = sm.state === 'RECORDING' ? 'recording' as const
    : sm.state === 'ANALYZING' ? 'stopped' as const
    : 'ready' as const;

  return (
    <div className="flex flex-col h-full" ref={containerRef}>
      {/* Media area */}
      <div className="relative flex-shrink-0">
        <ContentPlayer
          ref={playerRef}
          src={content.mediaUrl}
          mediaType={content.mediaType as 'video' | 'audio-with-image'}
          coverImageUrl={content.coverImageUrl}
          segments={content.segments}
          currentSegmentIndex={sm.currentSegmentIndex}
          onSegmentEnd={handleSegmentEnd}
          segmentKey={sm.currentSegmentIndex}
          overlayVisible={sm.state !== 'PLAYING'}
        >
          {/* Overlay content based on state */}
          {sm.state === 'PLAYING' && currentSegment && (
            <SubtitleText
              segment={currentSegment}
              onWordClick={handleSubtitleWordClick}
              activeWordIndex={wordInteraction.activeWordIndex}
              segmentIndex={sm.currentSegmentIndex}
            />
          )}

          {sm.state === 'PAUSED_FOR_RECORDING' && currentSegment && (
            <RecordingOverlay
              segment={currentSegment}
              recordingState="ready"
              onStartRecording={handleStartRecording}
              onStopRecording={handleStopRecording}
            />
          )}

          {sm.state === 'RECORDING' && currentSegment && (
            <RecordingOverlay
              segment={currentSegment}
              recordingState="recording"
              stream={recorder.stream}
              onStartRecording={handleStartRecording}
              onStopRecording={handleStopRecording}
            />
          )}

          {sm.state === 'ANALYZING' && (
            <UploadProgress step={flowStep} uploadPercent={uploadPercent} />
          )}

          {sm.state === 'SHOWING_SCORE' && currentScore && (
            <ScoreBreakdown
              analysisResult={currentScore}
              onContinue={handleNextSegment}
              onReRecord={handleReRecord}
            />
          )}

          {sm.state === 'COMPLETE' && (
            <SessionComplete
              totalScore={totalScore}
              totalMaxScore={totalMaxScore}
              onGenerateExercises={handleGenerateExercises}
              onFinish={handleFinish}
            />
          )}
        </ContentPlayer>

        {/* Translation popover */}
        {wordInteraction.activeWord && (
          <div ref={popoverRef}>
            <TranslationPopover
              germanText={wordInteraction.activeWord.german}
              translation={translation}
              loading={translationLoading}
              error={translationError}
              ttsLoading={ttsLoading}
              onPlayTTS={() => speak(wordInteraction.activeWord!.german)}
              position={position}
            />
          </div>
        )}
      </div>

      {/* Session controls (visible when paused/scored) */}
      {(sm.state === 'PAUSED_FOR_RECORDING' || sm.state === 'SHOWING_SCORE') && (
        <SessionControls
          onReplay={handleReplay}
          replayDisabled={sm.state === 'RECORDING' || sm.state === 'ANALYZING'}
          onReRecord={handleReRecord}
          onNextSegment={handleNextSegment}
          isLastSegment={sm.currentSegmentIndex >= content.segments.length - 1}
          currentSegment={sm.currentSegmentIndex + 1}
          totalSegments={content.segments.length}
          playbackSpeed={playbackSpeed}
          onSpeedChange={handleSpeedChange}
        />
      )}

      {/* Recording error */}
      {flowError && sm.state === 'ANALYZING' && (
        <div className="p-4">
          <RecordingError
            error={flowError}
            step={flowStep}
            onRetry={() => { setFlowError(null); handleReRecord(); }}
            onDismiss={() => { setFlowError(null); sm.reRecord(); }}
          />
        </div>
      )}

      {/* Transcript panel */}
      <TranscriptPanel
        segments={content.segments}
        currentSegmentIndex={sm.currentSegmentIndex}
        onWordClick={handleTranscriptWordClick}
        activeWordIndex={wordInteraction.activeWordIndex}
        activeSegmentIndex={sm.currentSegmentIndex}
        selectionRange={wordSelection.selection ? {
          startIndex: wordSelection.selection.startIndex,
          endIndex: wordSelection.selection.endIndex,
          segmentIndex: wordSelection.selection.segmentIndex,
        } : null}
      />

      {/* Exercise Prompt Modal */}
      <ExercisePrompt
        isOpen={showExercisePrompt}
        onStartExercises={handleGenerateExercises}
        onSkip={handleFinish}
        loading={exerciseLoading}
      />

      {/* Keyboard shortcuts help */}
      {showHelp && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center" onClick={() => setShowHelp(false)}>
          <div className="bg-white rounded-lg p-6 max-w-sm" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold mb-3">Keyboard Shortcuts</h3>
            <dl className="space-y-2">
              {SHORTCUTS.map(s => (
                <div key={s.key} className="flex justify-between">
                  <dt><kbd className="px-2 py-0.5 bg-gray-100 rounded text-sm font-mono">{s.key}</kbd></dt>
                  <dd className="text-sm text-gray-600">{s.description}</dd>
                </div>
              ))}
            </dl>
            <button type="button" onClick={() => setShowHelp(false)} className="mt-4 w-full py-2 bg-indigo-600 text-white rounded-lg text-sm">Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
