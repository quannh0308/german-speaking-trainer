import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { writeFile, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { computeMD5, computeSHA256, matchesETag, computeMD5FromBuffer } from "./hash.js";

const TEST_DIR = join(__dirname, "__test_hash_tmp__");

beforeAll(async () => {
  await mkdir(TEST_DIR, { recursive: true });
});

afterAll(async () => {
  await rm(TEST_DIR, { recursive: true, force: true });
});

describe("computeMD5", () => {
  it("returns correct MD5 hex for a known string", async () => {
    const filePath = join(TEST_DIR, "md5-test.txt");
    const content = "hello world";
    await writeFile(filePath, content);

    const result = await computeMD5(filePath);
    const expected = createHash("md5").update(content).digest("hex");

    expect(result).toBe(expected);
  });

  it("returns correct MD5 for an empty file", async () => {
    const filePath = join(TEST_DIR, "md5-empty.txt");
    await writeFile(filePath, "");

    const result = await computeMD5(filePath);
    // MD5 of empty string
    expect(result).toBe("d41d8cd98f00b204e9800998ecf8427e");
  });

  it("rejects for a non-existent file", async () => {
    await expect(computeMD5(join(TEST_DIR, "no-such-file.txt"))).rejects.toThrow();
  });
});

describe("computeSHA256", () => {
  it("returns correct SHA256 hex for a known string", async () => {
    const filePath = join(TEST_DIR, "sha256-test.txt");
    const content = "hello world";
    await writeFile(filePath, content);

    const result = await computeSHA256(filePath);
    const expected = createHash("sha256").update(content).digest("hex");

    expect(result).toBe(expected);
  });

  it("returns correct SHA256 for an empty file", async () => {
    const filePath = join(TEST_DIR, "sha256-empty.txt");
    await writeFile(filePath, "");

    const result = await computeSHA256(filePath);
    const expected = createHash("sha256").update("").digest("hex");

    expect(result).toBe(expected);
  });
});

describe("matchesETag", () => {
  it("returns true when local MD5 matches a quoted ETag", async () => {
    const filePath = join(TEST_DIR, "etag-match.txt");
    const content = "test content for etag";
    await writeFile(filePath, content);

    const md5 = createHash("md5").update(content).digest("hex");
    const etag = `"${md5}"`;

    const result = await matchesETag(filePath, etag);
    expect(result).toBe(true);
  });

  it("returns false when local MD5 does not match the ETag", async () => {
    const filePath = join(TEST_DIR, "etag-mismatch.txt");
    await writeFile(filePath, "some content");

    const result = await matchesETag(filePath, '"0000000000000000000000000000000"');
    expect(result).toBe(false);
  });

  it("returns false for multipart upload ETags (contains dash)", async () => {
    const filePath = join(TEST_DIR, "etag-multipart.txt");
    await writeFile(filePath, "multipart content");

    const result = await matchesETag(filePath, '"abc123def456-5"');
    expect(result).toBe(false);
  });

  it("handles unquoted ETags correctly", async () => {
    const filePath = join(TEST_DIR, "etag-unquoted.txt");
    const content = "unquoted etag test";
    await writeFile(filePath, content);

    const md5 = createHash("md5").update(content).digest("hex");

    const result = await matchesETag(filePath, md5);
    expect(result).toBe(true);
  });
});

describe("computeMD5FromBuffer", () => {
  it("returns correct MD5 for a buffer", () => {
    const buffer = Buffer.from("hello world");
    const expected = createHash("md5").update(buffer).digest("hex");

    const result = computeMD5FromBuffer(buffer);
    expect(result).toBe(expected);
  });

  it("returns correct MD5 for an empty buffer", () => {
    const buffer = Buffer.alloc(0);
    const result = computeMD5FromBuffer(buffer);
    expect(result).toBe("d41d8cd98f00b204e9800998ecf8427e");
  });
});
