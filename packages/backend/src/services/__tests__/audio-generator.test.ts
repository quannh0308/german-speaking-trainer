import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the Polly client
const { mockPollySend, mockS3Send } = vi.hoisted(() => ({
  mockPollySend: vi.fn(),
  mockS3Send: vi.fn(),
}));

vi.mock("@aws-sdk/client-polly", () => {
  return {
    PollyClient: class {
      send = mockPollySend;
    },
    SynthesizeSpeechCommand: class {
      input: unknown;
      constructor(input: unknown) {
        this.input = input;
      }
    },
  };
});

vi.mock("../../utils/s3.js", () => ({
  s3Client: { send: mockS3Send },
}));

vi.mock("../../utils/env.js", () => ({
  getEnv: vi.fn(() => ({
    CONTENT_TABLE_NAME: "test-content-table",
    SESSIONS_TABLE_NAME: "test-sessions-table",
    SCORES_TABLE_NAME: "test-scores-table",
    EXERCISES_TABLE_NAME: "test-exercises-table",
    TRANSLATIONS_TABLE_NAME: "test-translations-table",
    MEDIA_BUCKET_NAME: "test-media-bucket",
    RECORDINGS_BUCKET_NAME: "test-recordings-bucket",
    TTS_CACHE_BUCKET_NAME: "test-tts-bucket",
    SYNC_QUEUE_URL: "https://sqs.us-east-1.amazonaws.com/123456789/sync-queue",
    AWS_REGION: "us-east-1",
  })),
}));

import {
  generateSegmentAudio,
  computeWordTimings,
  parseSpeechMarksResponse,
  storeAudioInS3,
  type AudioSegmentInput,
  type SpeechMark,
} from "../audio-generator.js";

describe("audio-generator", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("parseSpeechMarksResponse", () => {
    it("parses newline-delimited JSON speech marks", () => {
      const raw = [
        '{"time":0,"type":"word","start":0,"end":5,"value":"Hallo"}',
        '{"time":500,"type":"word","start":6,"end":10,"value":"Welt"}',
      ].join("\n");

      const marks = parseSpeechMarksResponse(raw);

      expect(marks).toHaveLength(2);
      expect(marks[0]).toEqual({
        value: "Hallo",
        time: 0,
        type: "word",
        start: 0,
        end: 5,
      });
      expect(marks[1]).toEqual({
        value: "Welt",
        time: 500,
        type: "word",
        start: 6,
        end: 10,
      });
    });

    it("skips malformed lines", () => {
      const raw = [
        '{"time":0,"type":"word","start":0,"end":5,"value":"Hallo"}',
        "not valid json",
        '{"time":500,"type":"word","start":6,"end":10,"value":"Welt"}',
      ].join("\n");

      const marks = parseSpeechMarksResponse(raw);
      expect(marks).toHaveLength(2);
    });

    it("returns empty array for empty input", () => {
      const marks = parseSpeechMarksResponse("");
      expect(marks).toEqual([]);
    });
  });

  describe("computeWordTimings", () => {
    it("computes end times from next word start times", () => {
      const marks: SpeechMark[] = [
        { value: "Hallo", time: 0, type: "word", start: 0, end: 5 },
        { value: "Welt", time: 500, type: "word", start: 6, end: 10 },
      ];

      const timings = computeWordTimings(marks);

      expect(timings).toHaveLength(2);
      expect(timings[0]).toEqual({ word: "Hallo", startTime: 0, endTime: 500 });
      // Last word uses estimated duration (4 chars * 80ms = 320ms, min 200ms)
      expect(timings[1].word).toBe("Welt");
      expect(timings[1].startTime).toBe(500);
      expect(timings[1].endTime).toBe(500 + 4 * 80);
    });

    it("uses totalDurationMs for last word end time when provided", () => {
      const marks: SpeechMark[] = [
        { value: "Hallo", time: 0, type: "word", start: 0, end: 5 },
        { value: "Welt", time: 500, type: "word", start: 6, end: 10 },
      ];

      const timings = computeWordTimings(marks, 1000);

      expect(timings[1].endTime).toBe(1000);
    });

    it("returns empty array for empty marks", () => {
      const timings = computeWordTimings([]);
      expect(timings).toEqual([]);
    });

    it("handles single word with minimum duration", () => {
      const marks: SpeechMark[] = [
        { value: "Ja", time: 0, type: "word", start: 0, end: 2 },
      ];

      const timings = computeWordTimings(marks);

      // 2 chars * 80ms = 160ms, but min is 200ms
      expect(timings[0].endTime).toBe(200);
    });
  });

  describe("generateSegmentAudio", () => {
    it("returns empty array for empty input", async () => {
      const results = await generateSegmentAudio([]);
      expect(results).toEqual([]);
      expect(mockPollySend).not.toHaveBeenCalled();
    });

    it("generates audio and timings for a single segment", async () => {
      const audioData = Buffer.from("fake-mp3-data");
      const speechMarksData = [
        '{"time":0,"type":"word","start":0,"end":5,"value":"Hallo"}',
        '{"time":500,"type":"word","start":6,"end":10,"value":"Welt"}',
      ].join("\n");

      // First call: synthesizeSpeech (MP3)
      mockPollySend.mockResolvedValueOnce({
        AudioStream: audioData,
        ContentType: "audio/mpeg",
      });
      // Second call: getSpeechMarks (JSON)
      mockPollySend.mockResolvedValueOnce({
        AudioStream: Buffer.from(speechMarksData, "utf-8"),
        ContentType: "application/x-json-stream",
      });

      const segments: AudioSegmentInput[] = [
        { germanText: "Hallo Welt", segmentIndex: 0 },
      ];

      const results = await generateSegmentAudio(segments);

      expect(results).toHaveLength(1);
      expect(results[0].segmentIndex).toBe(0);
      expect(results[0].audioBuffer).toEqual(audioData);
      expect(results[0].contentType).toBe("audio/mpeg");
      expect(results[0].wordTimings).toHaveLength(2);
      expect(results[0].wordTimings[0].word).toBe("Hallo");
      expect(results[0].wordTimings[1].word).toBe("Welt");
      // Duration is last word's endTime
      expect(results[0].durationMs).toBe(results[0].wordTimings[1].endTime);
      expect(mockPollySend).toHaveBeenCalledTimes(2);
    });

    it("generates audio for multiple segments sequentially", async () => {
      const audioData1 = Buffer.from("segment-1-audio");
      const audioData2 = Buffer.from("segment-2-audio");
      const marks1 = '{"time":0,"type":"word","start":0,"end":3,"value":"Der"}';
      const marks2 = '{"time":0,"type":"word","start":0,"end":3,"value":"Die"}';

      // Segment 1: synthesize + marks
      mockPollySend.mockResolvedValueOnce({
        AudioStream: audioData1,
        ContentType: "audio/mpeg",
      });
      mockPollySend.mockResolvedValueOnce({
        AudioStream: Buffer.from(marks1, "utf-8"),
        ContentType: "application/x-json-stream",
      });
      // Segment 2: synthesize + marks
      mockPollySend.mockResolvedValueOnce({
        AudioStream: audioData2,
        ContentType: "audio/mpeg",
      });
      mockPollySend.mockResolvedValueOnce({
        AudioStream: Buffer.from(marks2, "utf-8"),
        ContentType: "application/x-json-stream",
      });

      const segments: AudioSegmentInput[] = [
        { germanText: "Der Bundestag tagt.", segmentIndex: 0 },
        { germanText: "Die Sonne scheint.", segmentIndex: 1 },
      ];

      const results = await generateSegmentAudio(segments);

      expect(results).toHaveLength(2);
      expect(results[0].segmentIndex).toBe(0);
      expect(results[0].audioBuffer).toEqual(audioData1);
      expect(results[1].segmentIndex).toBe(1);
      expect(results[1].audioBuffer).toEqual(audioData2);
      expect(mockPollySend).toHaveBeenCalledTimes(4);
    });

    it("propagates Polly errors", async () => {
      mockPollySend.mockRejectedValueOnce(new Error("Polly service error"));

      const segments: AudioSegmentInput[] = [
        { germanText: "Hallo Welt", segmentIndex: 0 },
      ];

      await expect(generateSegmentAudio(segments)).rejects.toThrow(
        "Polly service error",
      );
    });
  });

  describe("storeAudioInS3", () => {
    it("stores segment audio with correct key pattern", async () => {
      mockS3Send.mockResolvedValueOnce({});

      const audioBuffer = Buffer.from("segment-audio-data");
      const result = await storeAudioInS3("content-123", audioBuffer, "audio/mpeg", 2);

      expect(result.key).toBe("content/content-123/seg-2.mp3");
      expect(mockS3Send).toHaveBeenCalledTimes(1);

      const command = mockS3Send.mock.calls[0][0];
      expect(command.input.Bucket).toBe("test-media-bucket");
      expect(command.input.Key).toBe("content/content-123/seg-2.mp3");
      expect(command.input.Body).toEqual(audioBuffer);
      expect(command.input.ContentType).toBe("audio/mpeg");
    });

    it("stores full content audio when segmentIndex is undefined", async () => {
      mockS3Send.mockResolvedValueOnce({});

      const audioBuffer = Buffer.from("full-audio-data");
      const result = await storeAudioInS3("content-456", audioBuffer, "audio/mpeg");

      expect(result.key).toBe("content/content-456/audio.mp3");
      expect(mockS3Send).toHaveBeenCalledTimes(1);

      const command = mockS3Send.mock.calls[0][0];
      expect(command.input.Bucket).toBe("test-media-bucket");
      expect(command.input.Key).toBe("content/content-456/audio.mp3");
    });

    it("stores segment at index 0 correctly", async () => {
      mockS3Send.mockResolvedValueOnce({});

      const audioBuffer = Buffer.from("first-segment");
      const result = await storeAudioInS3("abc", audioBuffer, "audio/mpeg", 0);

      expect(result.key).toBe("content/abc/seg-0.mp3");
    });

    it("propagates S3 errors", async () => {
      mockS3Send.mockRejectedValueOnce(new Error("S3 access denied"));

      const audioBuffer = Buffer.from("data");
      await expect(
        storeAudioInS3("content-123", audioBuffer, "audio/mpeg", 0),
      ).rejects.toThrow("S3 access denied");
    });
  });
});
