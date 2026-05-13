import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, mkdir, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  setProjectRoot,
  resetProjectRootCache,
  getDataDir,
  getContentDir,
  getMediaDir,
  getRecordingsDir,
  getTtsCacheDir,
  getScoresDir,
  getExercisesDir,
  getTranslationsDir,
  getConfigDir,
  readJsonFile,
  writeJsonFile,
  listJsonFiles,
  listBinaryFiles,
  ensureDir,
  fileExists,
  getRelativePath,
} from "../local-store.js";

describe("local-store", () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "local-store-test-"));
    // Create the data directory structure
    await mkdir(join(tempDir, "data"), { recursive: true });
    // Create a package.json so findProjectRoot would work
    await writeFile(join(tempDir, "package.json"), '{"name":"test"}');
    // Override the project root for testing
    setProjectRoot(tempDir);
  });

  afterEach(async () => {
    resetProjectRootCache();
    await rm(tempDir, { recursive: true, force: true });
  });

  describe("directory path helpers", () => {
    it("getDataDir returns data/ under project root", async () => {
      const result = await getDataDir();
      expect(result).toBe(join(tempDir, "data"));
    });

    it("getContentDir returns data/content/", async () => {
      const result = await getContentDir();
      expect(result).toBe(join(tempDir, "data", "content"));
    });

    it("getMediaDir returns data/content/media/", async () => {
      const result = await getMediaDir();
      expect(result).toBe(join(tempDir, "data", "content", "media"));
    });

    it("getRecordingsDir returns data/recordings/", async () => {
      const result = await getRecordingsDir();
      expect(result).toBe(join(tempDir, "data", "recordings"));
    });

    it("getTtsCacheDir returns data/tts-cache/", async () => {
      const result = await getTtsCacheDir();
      expect(result).toBe(join(tempDir, "data", "tts-cache"));
    });

    it("getScoresDir returns data/scores/", async () => {
      const result = await getScoresDir();
      expect(result).toBe(join(tempDir, "data", "scores"));
    });

    it("getExercisesDir returns data/exercises/", async () => {
      const result = await getExercisesDir();
      expect(result).toBe(join(tempDir, "data", "exercises"));
    });

    it("getTranslationsDir returns data/translations/", async () => {
      const result = await getTranslationsDir();
      expect(result).toBe(join(tempDir, "data", "translations"));
    });

    it("getConfigDir returns data/config/", async () => {
      const result = await getConfigDir();
      expect(result).toBe(join(tempDir, "data", "config"));
    });
  });

  describe("readJsonFile", () => {
    it("reads and parses a valid JSON file", async () => {
      const filePath = join(tempDir, "data", "test.json");
      await mkdir(join(tempDir, "data"), { recursive: true });
      await writeFile(filePath, JSON.stringify({ hello: "world", count: 42 }));

      const result = await readJsonFile<{ hello: string; count: number }>(filePath);
      expect(result).toEqual({ hello: "world", count: 42 });
    });

    it("throws on non-existent file", async () => {
      await expect(readJsonFile("/nonexistent/file.json")).rejects.toThrow();
    });

    it("throws on invalid JSON", async () => {
      const filePath = join(tempDir, "data", "bad.json");
      await mkdir(join(tempDir, "data"), { recursive: true });
      await writeFile(filePath, "not valid json {{{");

      await expect(readJsonFile(filePath)).rejects.toThrow();
    });
  });

  describe("writeJsonFile", () => {
    it("writes formatted JSON with trailing newline", async () => {
      const filePath = join(tempDir, "data", "output.json");
      await writeJsonFile(filePath, { name: "test", value: 123 });

      const content = await readFile(filePath, "utf-8");
      expect(content).toBe('{\n  "name": "test",\n  "value": 123\n}\n');
    });

    it("creates parent directories if they do not exist", async () => {
      const filePath = join(tempDir, "data", "nested", "deep", "file.json");
      await writeJsonFile(filePath, { created: true });

      const result = await readJsonFile<{ created: boolean }>(filePath);
      expect(result.created).toBe(true);
    });
  });

  describe("listJsonFiles", () => {
    it("lists .json files recursively", async () => {
      const dir = join(tempDir, "data", "scores");
      await mkdir(join(dir, "sessions"), { recursive: true });
      await mkdir(join(dir, "weekly"), { recursive: true });

      await writeFile(join(dir, "cumulative.json"), "{}");
      await writeFile(join(dir, "sessions", "s1.json"), "{}");
      await writeFile(join(dir, "weekly", "2024-W01.json"), "{}");

      const files = await listJsonFiles(dir);
      expect(files).toHaveLength(3);
      expect(files).toContain(join(dir, "cumulative.json"));
      expect(files).toContain(join(dir, "sessions", "s1.json"));
      expect(files).toContain(join(dir, "weekly", "2024-W01.json"));
    });

    it("returns empty array for non-existent directory", async () => {
      const files = await listJsonFiles(join(tempDir, "nonexistent"));
      expect(files).toEqual([]);
    });

    it("skips .gitkeep files", async () => {
      const dir = join(tempDir, "data", "exercises");
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, ".gitkeep"), "");
      await writeFile(join(dir, "ex1.json"), "{}");

      const files = await listJsonFiles(dir);
      expect(files).toHaveLength(1);
      expect(files[0]).toContain("ex1.json");
    });
  });

  describe("listBinaryFiles", () => {
    it("lists non-.json files recursively", async () => {
      const dir = join(tempDir, "data", "content", "media");
      await mkdir(join(dir, "content1"), { recursive: true });

      await writeFile(join(dir, "content1.mp3"), "audio");
      await writeFile(join(dir, "content1.jpg"), "image");
      await writeFile(join(dir, "content1", "seg-0.mp3"), "segment");
      // This should be excluded
      await writeFile(join(dir, "metadata.json"), "{}");

      const files = await listBinaryFiles(dir);
      expect(files).toHaveLength(3);
      expect(files).toContain(join(dir, "content1.mp3"));
      expect(files).toContain(join(dir, "content1.jpg"));
      expect(files).toContain(join(dir, "content1", "seg-0.mp3"));
    });

    it("skips .gitkeep files", async () => {
      const dir = join(tempDir, "data", "recordings");
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, ".gitkeep"), "");
      await writeFile(join(dir, "rec.webm"), "audio");

      const files = await listBinaryFiles(dir);
      expect(files).toHaveLength(1);
      expect(files[0]).toContain("rec.webm");
    });
  });

  describe("ensureDir", () => {
    it("creates directory recursively", async () => {
      const dir = join(tempDir, "new", "nested", "dir");
      await ensureDir(dir);

      const exists = await fileExists(dir);
      expect(exists).toBe(true);
    });

    it("does not throw if directory already exists", async () => {
      const dir = join(tempDir, "data");
      await ensureDir(dir);
      // Should not throw
      await ensureDir(dir);
      const exists = await fileExists(dir);
      expect(exists).toBe(true);
    });
  });

  describe("fileExists", () => {
    it("returns true for existing file", async () => {
      const filePath = join(tempDir, "package.json");
      expect(await fileExists(filePath)).toBe(true);
    });

    it("returns true for existing directory", async () => {
      expect(await fileExists(join(tempDir, "data"))).toBe(true);
    });

    it("returns false for non-existent path", async () => {
      expect(await fileExists(join(tempDir, "nope.txt"))).toBe(false);
    });
  });

  describe("getRelativePath", () => {
    it("returns path relative to data directory", async () => {
      const absPath = join(tempDir, "data", "content", "media", "abc.mp3");
      const relPath = await getRelativePath(absPath);
      expect(relPath).toBe(join("content", "media", "abc.mp3"));
    });

    it("returns path for nested score files", async () => {
      const absPath = join(tempDir, "data", "scores", "sessions", "s1.json");
      const relPath = await getRelativePath(absPath);
      expect(relPath).toBe(join("scores", "sessions", "s1.json"));
    });
  });
});
