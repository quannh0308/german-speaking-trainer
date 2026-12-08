import { useEffect, useRef, useState } from 'react';

export interface MicLevelIndicatorProps {
  stream: MediaStream | null;
  showWarnings?: boolean;
}

export default function MicLevelIndicator({ stream, showWarnings = true }: MicLevelIndicatorProps) {
  const [level, setLevel] = useState(0);
  const [lowWarning, setLowWarning] = useState(false);
  const [noInputError, setNoInputError] = useState(false);
  const animRef = useRef<number>(0);
  const lowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noInputTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!stream) return;

    const ctx = new AudioContext();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);

    let consecutiveLow = 0;
    const tick = () => {
      analyser.getByteFrequencyData(data);
      const avg = data.reduce((a, b) => a + b, 0) / data.length / 255;
      setLevel(avg);
      if (avg < 0.1) consecutiveLow++;
      else consecutiveLow = 0;
      animRef.current = requestAnimationFrame(tick);
    };
    tick();

    if (showWarnings) {
      lowTimerRef.current = setTimeout(() => setLowWarning(true), 3000);
      noInputTimerRef.current = setTimeout(() => setNoInputError(true), 5000);
    }

    return () => {
      cancelAnimationFrame(animRef.current);
      ctx.close();
      if (lowTimerRef.current) clearTimeout(lowTimerRef.current);
      if (noInputTimerRef.current) clearTimeout(noInputTimerRef.current);
    };
  }, [stream, showWarnings]);

  // Clear warnings when level is adequate
  useEffect(() => {
    if (level >= 0.1) {
      setLowWarning(false);
      setNoInputError(false);
    }
  }, [level]);

  return (
    <div className="w-full space-y-1">
      <div className="w-full h-2 bg-white/20 rounded-full overflow-hidden" aria-label="Microphone level">
        <div
          className={`h-full rounded-full transition-all duration-75 ${level > 0.1 ? 'bg-success' : 'bg-warning'}`}
          style={{ width: `${Math.min(level * 100, 100)}%` }}
        />
      </div>
      {showWarnings && lowWarning && level < 0.1 && (
        <p className="text-warning-soft text-xs" role="alert">⚠️ Mic level too low — speak louder or move closer</p>
      )}
      {showWarnings && noInputError && level < 0.01 && (
        <p className="text-danger-soft text-xs" role="alert">❌ No audio input detected — check your microphone</p>
      )}
    </div>
  );
}
