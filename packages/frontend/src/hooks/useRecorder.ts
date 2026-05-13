import { useRef, useState, useCallback, useEffect, useMemo } from 'react';

/**
 * Recording lifecycle states:
 * - idle: Initial state, no microphone access yet
 * - requesting-permission: Waiting for user to grant microphone access
 * - ready: Microphone access granted, ready to record
 * - recording: Actively recording audio
 * - stopped: Recording finished, audio Blob available
 * - error: An error occurred (permission denied, no mic, etc.)
 */
export type RecorderState =
  | 'idle'
  | 'requesting-permission'
  | 'ready'
  | 'recording'
  | 'stopped'
  | 'error';

export interface UseRecorderReturn {
  /** Current recording lifecycle state */
  state: RecorderState;
  /** Recorded audio Blob (available after recording stops) */
  audioBlob: Blob | null;
  /** Active MediaStream (exposed for waveform visualization) */
  stream: MediaStream | null;
  /** Start recording audio */
  startRecording: () => void;
  /** Stop recording and produce the audio Blob */
  stopRecording: () => void;
  /** Reset to ready state for re-recording */
  reset: () => void;
  /** Error message if state is 'error' */
  error: string | null;
}

/**
 * Custom hook wrapping the browser MediaRecorder API.
 *
 * Manages the full recording lifecycle:
 * 1. Requests microphone permission via getUserMedia
 * 2. Creates a MediaRecorder from the audio stream
 * 3. Provides start/stop controls
 * 4. Returns the recorded audio as a Blob (webm or ogg format)
 * 5. Cleans up the media stream on unmount
 *
 * Usage:
 * ```tsx
 * const recorder = useRecorder();
 * // recorder.startRecording() — begins capture
 * // recorder.stopRecording() — ends capture, populates recorder.audioBlob
 * // recorder.stream — pass to AnalyserNode for waveform visualization
 * ```
 */
export function useRecorder(): UseRecorderReturn {
  const [state, setState] = useState<RecorderState>('idle');
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  // Determine the best supported MIME type for recording
  const getMimeType = useCallback((): string => {
    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/ogg',
    ];
    for (const mime of candidates) {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    }
    // Fallback — let the browser decide
    return '';
  }, []);

  // Clean up the media stream tracks
  const cleanupStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setStream(null);
    }
  }, []);

  // Request microphone permission and obtain the MediaStream
  const requestPermission = useCallback(async () => {
    // Check if MediaRecorder is supported
    if (typeof MediaRecorder === 'undefined') {
      setError('MediaRecorder is not supported in this browser');
      setState('error');
      return;
    }

    // Check if getUserMedia is available
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Microphone access is not available in this browser');
      setState('error');
      return;
    }

    setState('requesting-permission');
    setError(null);

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = mediaStream;
      setStream(mediaStream);
      setState('ready');
    } catch (err: unknown) {
      cleanupStream();
      if (err instanceof DOMException) {
        switch (err.name) {
          case 'NotAllowedError':
            setError('Microphone permission was denied');
            break;
          case 'NotFoundError':
            setError('No microphone found on this device');
            break;
          case 'NotReadableError':
            setError('Microphone is already in use by another application');
            break;
          default:
            setError(`Microphone error: ${err.message}`);
        }
      } else {
        setError('An unexpected error occurred while accessing the microphone');
      }
      setState('error');
    }
  }, [cleanupStream]);

  // Start recording audio
  const startRecording = useCallback(() => {
    // If we don't have a stream yet, request permission first then start
    if (!streamRef.current) {
      requestPermission().then(() => {
        // After permission is granted, start recording in the next tick
        // We need to check streamRef again since requestPermission is async
        if (streamRef.current && state !== 'error') {
          const mimeType = getMimeType();
          const options: MediaRecorderOptions = mimeType ? { mimeType } : {};

          try {
            const recorder = new MediaRecorder(streamRef.current, options);
            mediaRecorderRef.current = recorder;
            chunksRef.current = [];

            recorder.ondataavailable = (event: BlobEvent) => {
              if (event.data.size > 0) {
                chunksRef.current.push(event.data);
              }
            };

            recorder.onstop = () => {
              const recordedMime = mimeType || 'audio/webm';
              const blob = new Blob(chunksRef.current, { type: recordedMime });
              setAudioBlob(blob);
              setState('stopped');
              chunksRef.current = [];
            };

            recorder.onerror = () => {
              setError('An error occurred during recording');
              setState('error');
              chunksRef.current = [];
            };

            recorder.start();
            setAudioBlob(null);
            setState('recording');
          } catch (recErr: unknown) {
            const message = recErr instanceof Error ? recErr.message : 'Failed to start recording';
            setError(message);
            setState('error');
          }
        }
      });
      return;
    }

    // Stream already available — start recording directly
    const mimeType = getMimeType();
    const options: MediaRecorderOptions = mimeType ? { mimeType } : {};

    try {
      const recorder = new MediaRecorder(streamRef.current, options);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const recordedMime = mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: recordedMime });
        setAudioBlob(blob);
        setState('stopped');
        chunksRef.current = [];
      };

      recorder.onerror = () => {
        setError('An error occurred during recording');
        setState('error');
        chunksRef.current = [];
      };

      recorder.start();
      setAudioBlob(null);
      setState('recording');
    } catch (recErr: unknown) {
      const message = recErr instanceof Error ? recErr.message : 'Failed to start recording';
      setError(message);
      setState('error');
    }
  }, [getMimeType, requestPermission, state]);

  // Stop recording
  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state === 'recording') {
      recorder.stop();
      // State transitions to 'stopped' in the onstop handler
    }
  }, []);

  // Reset to ready state for re-recording
  const reset = useCallback(() => {
    setAudioBlob(null);
    setError(null);
    // If we still have a valid stream, go back to ready
    if (streamRef.current && streamRef.current.active) {
      setState('ready');
    } else {
      // Stream was lost — need to re-request permission
      cleanupStream();
      setState('idle');
    }
  }, [cleanupStream]);

  // Clean up on unmount: stop tracks and release resources
  useEffect(() => {
    return () => {
      // Stop any active recording
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      // Release the media stream
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  return useMemo(
    () => ({
      state,
      audioBlob,
      stream,
      startRecording,
      stopRecording,
      reset,
      error,
    }),
    [state, audioBlob, stream, startRecording, stopRecording, reset, error]
  );
}
