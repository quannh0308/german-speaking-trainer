import { useEffect, useRef } from 'react';

export interface WaveformProps {
  /** Active MediaStream from the recorder (null when not recording) */
  stream: MediaStream | null;
  /** Number of bars to render */
  barCount?: number;
  /** Bar color (CSS color string) */
  barColor?: string;
  /** Height of the container in pixels */
  height?: number;
}

/**
 * Real-time waveform visualization using Web Audio API.
 *
 * Connects to a MediaStream via an AnalyserNode and renders
 * frequency data as animated SVG bars that respond to actual
 * audio input levels.
 */
export default function Waveform({
  stream,
  barCount = 32,
  barColor = '#f87171',
  height = 48,
}: WaveformProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const animationRef = useRef<number>(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);

  useEffect(() => {
    if (!stream) {
      // No stream — clean up and show idle bars
      cleanup();
      return;
    }

    // Create AudioContext and AnalyserNode
    const audioContext = new AudioContext();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.7;

    // Connect the stream to the analyser
    const source = audioContext.createMediaStreamSource(stream);
    source.connect(analyser);

    audioContextRef.current = audioContext;
    analyserRef.current = analyser;
    sourceRef.current = source;

    // Start the animation loop
    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    const draw = () => {
      analyser.getByteFrequencyData(dataArray);
      updateBars(dataArray);
      animationRef.current = requestAnimationFrame(draw);
    };

    animationRef.current = requestAnimationFrame(draw);

    return () => {
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stream]);

  function cleanup() {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = 0;
    }
    if (sourceRef.current) {
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close();
      audioContextRef.current = null;
    }
    analyserRef.current = null;

    // Reset bars to idle state
    resetBars();
  }

  function updateBars(dataArray: Uint8Array) {
    const svg = svgRef.current;
    if (!svg) return;

    const bars = svg.querySelectorAll('rect[data-bar]');
    const binCount = dataArray.length;

    bars.forEach((bar, i) => {
      // Map bar index to frequency bin
      const binIndex = Math.floor((i / barCount) * binCount);
      const value = dataArray[binIndex] ?? 0;
      // Normalize to 0-1 range, with a minimum height so bars are always visible
      const normalized = Math.max(0.08, value / 255);
      const barHeight = normalized * height;
      const y = (height - barHeight) / 2;

      bar.setAttribute('height', String(barHeight));
      bar.setAttribute('y', String(y));
    });
  }

  function resetBars() {
    const svg = svgRef.current;
    if (!svg) return;

    const bars = svg.querySelectorAll('rect[data-bar]');
    bars.forEach((bar, i) => {
      // Idle state: small bars with a sine wave pattern
      const idleHeight = height * (0.15 + 0.1 * Math.sin(i * 0.6));
      const y = (height - idleHeight) / 2;
      bar.setAttribute('height', String(idleHeight));
      bar.setAttribute('y', String(y));
    });
  }

  // Calculate bar dimensions
  const gap = 2;
  const barWidth = 3;
  const totalWidth = barCount * (barWidth + gap) - gap;

  return (
    <svg
      ref={svgRef}
      width="100%"
      height={height}
      viewBox={`0 0 ${totalWidth} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      className="w-full max-w-md"
    >
      {Array.from({ length: barCount }).map((_, i) => {
        const idleHeight = height * (0.15 + 0.1 * Math.sin(i * 0.6));
        const y = (height - idleHeight) / 2;
        return (
          <rect
            key={i}
            data-bar=""
            x={i * (barWidth + gap)}
            y={y}
            width={barWidth}
            height={idleHeight}
            rx={1.5}
            fill={barColor}
            opacity={0.85}
          />
        );
      })}
    </svg>
  );
}
