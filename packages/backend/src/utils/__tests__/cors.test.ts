import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

describe("cors", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    delete process.env.ALLOWED_ORIGIN;
  });

  it("returns * when ALLOWED_ORIGIN is not set", async () => {
    delete process.env.ALLOWED_ORIGIN;
    const { corsHeaders } = await import("../cors.js");
    const headers = corsHeaders();
    expect(headers["Access-Control-Allow-Origin"]).toBe("*");
    expect(headers["Access-Control-Allow-Headers"]).toBe("Content-Type,Authorization");
    expect(headers["Access-Control-Allow-Methods"]).toBe("GET,POST,PUT,DELETE,OPTIONS");
  });

  it("returns configured origin when ALLOWED_ORIGIN is set", async () => {
    process.env.ALLOWED_ORIGIN = "https://d123.cloudfront.net";
    const { corsHeaders } = await import("../cors.js");
    const headers = corsHeaders();
    expect(headers["Access-Control-Allow-Origin"]).toBe("https://d123.cloudfront.net");
  });
});
