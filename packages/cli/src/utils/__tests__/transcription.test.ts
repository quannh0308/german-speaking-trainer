import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  parseTranscriptFile,
  parseTranscribeResults,
  transcribeAudio,
  type TranscribeRawResult,
} from "../transcription.js";

// Mock AWS SDK clients
vi.mock("@aws-sdk/client-s3", () => {
  class MockPutObjectCommand {
    constructor(public input: any) {}
  }
  return {
    PutObjectCommand: MockPutObjectCommand,
    S3Client: vi.fn(),
  };
});

const mockTranscribeSend = vi.fn();

vi.mock("@aws-sdk/client-transcribe", () => {
  class MockStartTranscriptionJobCommand {
    constructor(public input: any) {}
  }
  class MockGetTranscriptionJobCommand {
    constructor(public input: any) {}
  }
  class MockTranscribeClient {
    send = mockTranscribeSend;
    constructor(_config?: any) {}
  }
  return {
    TranscribeClient: MockTranscribeClient,
    StartTranscriptionJobCommand: MockStartTranscriptionJobCommand,
    GetTranscriptionJobCommand: MockGetTranscriptionJobCommand,
    TranscriptionJobStatus: {
      COMPLETED: "COMPLETED",
      FAILED: "FAILED",
      IN_PROGRESS: "IN_PROGRESS",
    },
  };
});

vi.mock("../aws-clients.js", () => ({
  createS3Client: vi.fn().mockReturnValue({ send: vi.fn() }),
  getMediaBucketName: vi.fn().mockReturnValue("test-media-bucket"),
  getRegion: vi.fn().mockReturnValue("us-east-1"),
}));

describe("transcription", () => {
  describe("parseTranscriptFile", () => {
    let tempDir: string;

    beforeEach(async () => {
      tempDir = await mkdtemp(join(tmpdir(), "transcription-test-"));
    });

    it("parses a multi-line transcript into segments", async () => {
      const filePath = join(tempDir, "transcript.txt");
      await writeFile(filePath, "Hallo, wie geht es Ihnen?\nIch bin gut, danke.");

      const result = await parseTranscriptFile(filePath);

      expect(result.segments).toHaveLength(2);
      expect(result.segments[0].germanText).toBe("Hallo, wie geht es Ihnen?");
      expect(result.segments[1].germanText).toBe("Ich bin gut, danke.");
    });

    it("assigns estimated timestamps based on word count", async () => {
      const filePath = join(tempDir, "transcript.txt");
      await writeFile(filePath, "Eins zwei drei");

      const result = await parseTranscriptFile(filePath);

      expect(result.segments).toHaveLength(1);
      const seg = result.segments[0];
      expect(seg.words).toHaveLength(3);
      expect(seg.words[0].startTime).toBe(0);
      expect(seg.words[0].endTime).toBeCloseTo(0.4);
      expect(seg.words[1].startTime).toBeCloseTo(0.4);
      expect(seg.words[1].endTime).toBeCloseTo(0.8);
      expect(seg.words[2].startTime).toBeCloseTo(0.8);
      expect(seg.words[2].endTime).toBeCloseTo(1.2);
      expect(seg.startTime).toBe(0);
      expect(seg.endTime).toBeCloseTo(1.2);
    });

    it("skips empty lines", async () => {
      const filePath = join(tempDir, "transcript.txt");
      await writeFile(filePath, "Erste Zeile\n\n\nZweite Zeile\n");

      const result = await parseTranscriptFile(filePath);

      expect(result.segments).toHaveLength(2);
      expect(result.segments[0].germanText).toBe("Erste Zeile");
      expect(result.segments[1].germanText).toBe("Zweite Zeile");
    });

    it("returns empty segments for an empty file", async () => {
      const filePath = join(tempDir, "empty.txt");
      await writeFile(filePath, "");

      const result = await parseTranscriptFile(filePath);

      expect(result.segments).toHaveLength(0);
    });

    it("trims whitespace from lines", async () => {
      const filePath = join(tempDir, "transcript.txt");
      await writeFile(filePath, "  Hallo Welt  \n  Guten Tag  ");

      const result = await parseTranscriptFile(filePath);

      expect(result.segments[0].germanText).toBe("Hallo Welt");
      expect(result.segments[1].germanText).toBe("Guten Tag");
    });

    afterEach(async () => {
      await rm(tempDir, { recursive: true, force: true });
    });
  });

  describe("parseTranscribeResults", () => {
    it("groups words into segments by sentence-ending punctuation", () => {
      const raw: TranscribeRawResult = {
        results: {
          items: [
            { type: "pronunciation", start_time: "0.0", end_time: "0.5", alternatives: [{ content: "Hallo" }] },
            { type: "punctuation", alternatives: [{ content: "," }] },
            { type: "pronunciation", start_time: "0.6", end_time: "1.0", alternatives: [{ content: "wie" }] },
            { type: "pronunciation", start_time: "1.1", end_time: "1.5", alternatives: [{ content: "geht" }] },
            { type: "pronunciation", start_time: "1.6", end_time: "2.0", alternatives: [{ content: "es" }] },
            { type: "punctuation", alternatives: [{ content: "?" }] },
            { type: "pronunciation", start_time: "2.5", end_time: "3.0", alternatives: [{ content: "Gut" }] },
            { type: "punctuation", alternatives: [{ content: "." }] },
          ],
        },
      };

      const result = parseTranscribeResults(raw);

      expect(result.segments).toHaveLength(2);
      expect(result.segments[0].germanText).toBe("Hallo, wie geht es?");
      expect(result.segments[0].startTime).toBe(0.0);
      expect(result.segments[0].endTime).toBe(2.0);
      expect(result.segments[0].words).toHaveLength(4);
      expect(result.segments[1].germanText).toBe("Gut.");
      expect(result.segments[1].startTime).toBe(2.5);
      expect(result.segments[1].endTime).toBe(3.0);
    });

    it("creates a new segment on large time gaps", () => {
      const raw: TranscribeRawResult = {
        results: {
          items: [
            { type: "pronunciation", start_time: "0.0", end_time: "0.5", alternatives: [{ content: "Eins" }] },
            { type: "pronunciation", start_time: "0.6", end_time: "1.0", alternatives: [{ content: "zwei" }] },
            // Gap > 1.5s
            { type: "pronunciation", start_time: "3.0", end_time: "3.5", alternatives: [{ content: "drei" }] },
            { type: "pronunciation", start_time: "3.6", end_time: "4.0", alternatives: [{ content: "vier" }] },
          ],
        },
      };

      const result = parseTranscribeResults(raw);

      expect(result.segments).toHaveLength(2);
      expect(result.segments[0].germanText).toBe("Eins zwei");
      expect(result.segments[0].words).toHaveLength(2);
      expect(result.segments[1].germanText).toBe("drei vier");
      expect(result.segments[1].words).toHaveLength(2);
    });

    it("appends punctuation to the preceding word text", () => {
      const raw: TranscribeRawResult = {
        results: {
          items: [
            { type: "pronunciation", start_time: "0.0", end_time: "0.5", alternatives: [{ content: "Hallo" }] },
            { type: "punctuation", alternatives: [{ content: "!" }] },
          ],
        },
      };

      const result = parseTranscribeResults(raw);

      expect(result.segments).toHaveLength(1);
      expect(result.segments[0].germanText).toBe("Hallo!");
    });

    it("returns empty segments for empty items", () => {
      const raw: TranscribeRawResult = { results: { items: [] } };

      const result = parseTranscribeResults(raw);

      expect(result.segments).toHaveLength(0);
    });

    it("handles missing results gracefully", () => {
      const raw: TranscribeRawResult = {};

      const result = parseTranscribeResults(raw);

      expect(result.segments).toHaveLength(0);
    });

    it("flushes remaining words as a final segment", () => {
      const raw: TranscribeRawResult = {
        results: {
          items: [
            { type: "pronunciation", start_time: "0.0", end_time: "0.5", alternatives: [{ content: "Hallo" }] },
            { type: "pronunciation", start_time: "0.6", end_time: "1.0", alternatives: [{ content: "Welt" }] },
          ],
        },
      };

      const result = parseTranscribeResults(raw);

      expect(result.segments).toHaveLength(1);
      expect(result.segments[0].germanText).toBe("Hallo Welt");
      expect(result.segments[0].startTime).toBe(0.0);
      expect(result.segments[0].endTime).toBe(1.0);
    });
  });

  describe("transcribeAudio", () => {
    let tempDir: string;

    beforeEach(async () => {
      vi.clearAllMocks();
      tempDir = await mkdtemp(join(tmpdir(), "transcribe-test-"));
      // Mock global fetch for transcript results
      global.fetch = vi.fn();
    });

    afterEach(async () => {
      await rm(tempDir, { recursive: true, force: true });
    });

    it("throws when transcription job fails", async () => {
      const { createS3Client } = await import("../aws-clients.js");
      const mockS3Send = vi.fn().mockResolvedValue({});
      vi.mocked(createS3Client).mockReturnValue({ send: mockS3Send } as any);

      mockTranscribeSend
        // StartTranscriptionJobCommand
        .mockResolvedValueOnce({})
        // GetTranscriptionJobCommand — FAILED
        .mockResolvedValueOnce({
          TranscriptionJob: {
            TranscriptionJobStatus: "FAILED",
            FailureReason: "Invalid audio format",
          },
        });

      const audioPath = join(tempDir, "test.mp3");
      await writeFile(audioPath, "fake audio");

      await expect(
        transcribeAudio(audioPath, { pollIntervalMs: 10, maxPollAttempts: 5 })
      ).rejects.toThrow("Transcription job failed: Invalid audio format");
    });

    it("throws on timeout when job stays in progress", async () => {
      const { createS3Client } = await import("../aws-clients.js");
      const mockS3Send = vi.fn().mockResolvedValue({});
      vi.mocked(createS3Client).mockReturnValue({ send: mockS3Send } as any);

      mockTranscribeSend
        // StartTranscriptionJobCommand
        .mockResolvedValueOnce({})
        // GetTranscriptionJobCommand — always IN_PROGRESS
        .mockResolvedValue({
          TranscriptionJob: {
            TranscriptionJobStatus: "IN_PROGRESS",
          },
        });

      const audioPath = join(tempDir, "test.mp3");
      await writeFile(audioPath, "fake audio");

      await expect(
        transcribeAudio(audioPath, { pollIntervalMs: 10, maxPollAttempts: 3 })
      ).rejects.toThrow("timed out after 3 polling attempts");
    });

    it("completes successfully and returns parsed segments", async () => {
      const { createS3Client } = await import("../aws-clients.js");
      const mockS3Send = vi.fn().mockResolvedValue({});
      vi.mocked(createS3Client).mockReturnValue({ send: mockS3Send } as any);

      mockTranscribeSend
        // StartTranscriptionJobCommand
        .mockResolvedValueOnce({})
        // GetTranscriptionJobCommand — COMPLETED
        .mockResolvedValueOnce({
          TranscriptionJob: {
            TranscriptionJobStatus: "COMPLETED",
            Transcript: {
              TranscriptFileUri: "https://s3.amazonaws.com/bucket/transcript.json",
            },
          },
        });

      const transcriptData: TranscribeRawResult = {
        results: {
          items: [
            { type: "pronunciation", start_time: "0.0", end_time: "0.5", alternatives: [{ content: "Hallo" }] },
            { type: "punctuation", alternatives: [{ content: "." }] },
          ],
        },
      };

      vi.mocked(global.fetch).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(transcriptData),
      } as any);

      const audioPath = join(tempDir, "test.mp3");
      await writeFile(audioPath, "fake audio");

      const result = await transcribeAudio(audioPath, { pollIntervalMs: 10 });

      expect(result.segments).toHaveLength(1);
      expect(result.segments[0].germanText).toBe("Hallo.");
      expect(result.segments[0].words[0].word).toBe("Hallo");
    });
  });
});
