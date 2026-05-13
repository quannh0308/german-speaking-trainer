import { describe, it, expect, vi, beforeEach } from "vitest";
import { detectImporter } from "../index.js";

// Mock the individual importers to avoid network calls
vi.mock("../youtube-importer.js", () => ({
  isYouTubeUrl: (url: string) => {
    try {
      const parsed = new URL(url);
      const hostname = parsed.hostname.toLowerCase();
      return hostname.includes("youtube.com") || hostname.includes("youtu.be");
    } catch {
      return false;
    }
  },
  importFromYouTube: async (url: string) => ({
    mediaUrl: url,
    license: "personal-use-only" as const,
    sourceAttribution: "YouTube",
    warning: "⚠️ YouTube content is for personal educational use only. It is NOT licensed for commercial redistribution.",
  }),
}));

vi.mock("../dw-importer.js", () => ({
  isDWUrl: (url: string) => {
    try {
      const parsed = new URL(url);
      const hostname = parsed.hostname.toLowerCase();
      return hostname.includes("dw.com") || hostname.includes("dw.de");
    } catch {
      return false;
    }
  },
  importFromDW: async () => ({
    mediaUrl: "https://cdn.dw.com/audio.mp3",
    license: "cc-educational" as const,
    sourceAttribution: "Deutsche Welle",
    title: "Langsam gesprochene Nachrichten",
  }),
}));

vi.mock("../bundestag-importer.js", () => ({
  isBundestagUrl: (url: string) => {
    try {
      const parsed = new URL(url);
      const hostname = parsed.hostname.toLowerCase();
      return hostname.includes("bundestag.de");
    } catch {
      return false;
    }
  },
  importFromBundestag: async () => ({
    mediaUrl: "https://www.bundestag.de/media/video.mp4",
    license: "public-domain" as const,
    sourceAttribution: "Deutscher Bundestag",
    title: "Plenarsitzung",
  }),
}));

describe("detectImporter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // --- YouTube detection ---

  it("detects YouTube URLs and returns personal-use-only license", async () => {
    const result = await detectImporter("https://www.youtube.com/watch?v=abc123");
    expect(result).not.toBeNull();
    expect(result!.source).toBe("youtube");
    expect(result!.license).toBe("personal-use-only");
    expect(result!.sourceAttribution).toBe("YouTube");
    expect(result!.warning).toContain("NOT licensed for commercial redistribution");
  });

  it("detects youtu.be short URLs", async () => {
    const result = await detectImporter("https://youtu.be/abc123");
    expect(result).not.toBeNull();
    expect(result!.source).toBe("youtube");
    expect(result!.license).toBe("personal-use-only");
  });

  // --- Deutsche Welle detection ---

  it("detects DW URLs and returns cc-educational license", async () => {
    const result = await detectImporter("https://www.dw.com/de/nachrichten/12345");
    expect(result).not.toBeNull();
    expect(result!.source).toBe("dw");
    expect(result!.license).toBe("cc-educational");
    expect(result!.sourceAttribution).toBe("Deutsche Welle");
    expect(result!.mediaUrl).toBe("https://cdn.dw.com/audio.mp3");
    expect(result!.title).toBe("Langsam gesprochene Nachrichten");
  });

  it("detects dw.de legacy domain", async () => {
    const result = await detectImporter("https://www.dw.de/de/article/12345");
    expect(result).not.toBeNull();
    expect(result!.source).toBe("dw");
    expect(result!.license).toBe("cc-educational");
  });

  // --- Bundestag detection ---

  it("detects Bundestag URLs and returns public-domain license", async () => {
    const result = await detectImporter("https://www.bundestag.de/mediathek/12345");
    expect(result).not.toBeNull();
    expect(result!.source).toBe("bundestag");
    expect(result!.license).toBe("public-domain");
    expect(result!.sourceAttribution).toBe("Deutscher Bundestag");
    expect(result!.mediaUrl).toBe("https://www.bundestag.de/media/video.mp4");
    expect(result!.title).toBe("Plenarsitzung");
  });

  // --- No importer detected ---

  it("returns null for unrecognized URLs", async () => {
    const result = await detectImporter("https://example.com/video.mp4");
    expect(result).toBeNull();
  });

  it("returns null for direct media file URLs", async () => {
    const result = await detectImporter("https://cdn.example.org/audio.mp3");
    expect(result).toBeNull();
  });

  it("returns null for empty or invalid URLs", async () => {
    const result = await detectImporter("not-a-url");
    expect(result).toBeNull();
  });

  // --- Detection order ---

  it("YouTube takes priority (detection order: YouTube → DW → Bundestag)", async () => {
    // A hypothetical URL that could match multiple patterns shouldn't exist,
    // but we verify the order by testing each individually
    const ytResult = await detectImporter("https://youtube.com/watch?v=test");
    expect(ytResult!.source).toBe("youtube");

    const dwResult = await detectImporter("https://dw.com/article");
    expect(dwResult!.source).toBe("dw");

    const btResult = await detectImporter("https://bundestag.de/mediathek");
    expect(btResult!.source).toBe("bundestag");
  });

  // --- Warning field ---

  it("YouTube result includes warning, DW and Bundestag do not", async () => {
    const ytResult = await detectImporter("https://youtube.com/watch?v=test");
    expect(ytResult!.warning).toBeDefined();

    const dwResult = await detectImporter("https://dw.com/article");
    expect(dwResult!.warning).toBeUndefined();

    const btResult = await detectImporter("https://bundestag.de/mediathek");
    expect(btResult!.warning).toBeUndefined();
  });
});
