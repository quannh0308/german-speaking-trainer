import { useState, useEffect, useRef, useCallback } from 'react';

const STORAGE_KEY = 'onboarding_complete';

export function isOnboardingComplete(): boolean {
  return localStorage.getItem(STORAGE_KEY) === 'true';
}

export function resetOnboarding(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(!isOnboardingComplete());
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animRef = useRef<number>(0);

  const cleanup = useCallback(() => {
    cancelAnimationFrame(animRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => () => cleanup(), [cleanup]);

  const requestMic = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length / 255;
        setMicLevel(avg);
        animRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      setMicError('Microphone access denied. Please allow mic access in your browser settings.');
    }
  }, []);

  useEffect(() => {
    if (step === 2) requestMic();
    return () => { if (step === 2) cleanup(); };
  }, [step, requestMic, cleanup]);

  const finish = () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    cleanup();
    setVisible(false);
  };

  if (!visible) return null;

  const steps = [
    <div key="welcome" className="text-center space-y-4">
      <h2 className="text-3xl font-bold text-white">Welcome to German Speaking Trainer</h2>
      <p className="text-white/80 text-lg">Practice speaking German with real content. Listen, repeat, and get instant feedback on your pronunciation.</p>
    </div>,
    <div key="how" className="text-center space-y-4">
      <h2 className="text-2xl font-bold text-white">How It Works</h2>
      <div className="flex flex-col gap-3 text-white/80 text-left max-w-sm mx-auto">
        <p>🎧 <strong>Play</strong> — Listen to a native speaker segment</p>
        <p>🎙️ <strong>Record</strong> — Repeat what you heard</p>
        <p>📊 <strong>Score</strong> — Get word-by-word pronunciation feedback</p>
      </div>
    </div>,
    <div key="mic" className="text-center space-y-4">
      <h2 className="text-2xl font-bold text-white">Microphone Check</h2>
      {micError ? (
        <p className="text-danger-soft">{micError}</p>
      ) : (
        <>
          <p className="text-white/80">Speak to test your microphone:</p>
          <div className="w-64 h-4 bg-white/20 rounded-full mx-auto overflow-hidden" aria-label="Microphone level">
            <div className="h-full bg-success rounded-full transition-all duration-75" style={{ width: `${micLevel * 100}%` }} />
          </div>
          <p className="text-white/60 text-sm">{micLevel > 0.05 ? '✓ Mic working!' : 'Waiting for audio...'}</p>
        </>
      )}
    </div>,
  ];

  return (
    <div className="fixed inset-0 z-50 bg-accent-strong/95 flex items-center justify-center p-4" role="dialog" aria-label="Onboarding">
      <div className="max-w-md w-full space-y-8">
        {steps[step]}
        <div className="flex justify-between items-center">
          <div className="flex gap-1">
            {steps.map((_, i) => (
              <div key={i} className={`w-2 h-2 rounded-full ${i === step ? 'bg-surface' : 'bg-white/30'}`} />
            ))}
          </div>
          <div className="flex gap-2">
            {step > 0 && <button type="button" onClick={() => setStep(s => s - 1)} className="px-4 py-2 text-white/70 hover:text-white">Back</button>}
            {step < 2 ? (
              <button type="button" onClick={() => setStep(s => s + 1)} className="px-5 py-2 bg-surface text-accent-strong font-medium rounded-lg hover:bg-white/90">Next</button>
            ) : (
              <button type="button" onClick={finish} className="px-5 py-2 bg-surface text-accent-strong font-medium rounded-lg hover:bg-white/90">Get Started</button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
