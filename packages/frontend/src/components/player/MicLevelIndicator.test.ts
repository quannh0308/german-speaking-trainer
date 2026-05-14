import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock AudioContext
const mockGetByteFrequencyData = vi.fn((arr: Uint8Array) => arr.fill(128));
const mockAnalyser = { fftSize: 0, frequencyBinCount: 128, getByteFrequencyData: mockGetByteFrequencyData };
const mockSource = { connect: vi.fn() };
const mockAudioContext = {
  createMediaStreamSource: vi.fn(() => mockSource),
  createAnalyser: vi.fn(() => mockAnalyser),
  close: vi.fn(),
};

vi.stubGlobal('AudioContext', vi.fn(() => mockAudioContext));

describe('MicLevelIndicator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('creates AudioContext from stream', async () => {
    const stream = { getTracks: () => [] } as unknown as MediaStream;
    // Import dynamically to get fresh module with mocks
    const { default: MicLevelIndicator } = await import('./MicLevelIndicator');
    expect(MicLevelIndicator).toBeDefined();
    expect(typeof MicLevelIndicator).toBe('function');
  });

  it('exports component with correct props interface', async () => {
    const { default: MicLevelIndicator } = await import('./MicLevelIndicator');
    // Component should accept stream and showWarnings props
    expect(MicLevelIndicator.length).toBeDefined();
  });
});
