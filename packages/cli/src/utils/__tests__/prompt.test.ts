import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { promptLicense } from "../prompt.js";
import { createInterface } from "node:readline";

vi.mock("node:readline", () => ({
  createInterface: vi.fn(),
}));

describe("promptLicense", () => {
  let mockQuestion: ReturnType<typeof vi.fn>;
  let mockClose: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockClose = vi.fn();
    mockQuestion = vi.fn();
    vi.mocked(createInterface).mockReturnValue({
      question: mockQuestion,
      close: mockClose,
    } as unknown as ReturnType<typeof createInterface>);
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 'owned' when user selects option 1", async () => {
    mockQuestion.mockImplementation((_prompt: string, cb: (answer: string) => void) => {
      cb("1");
    });

    const result = await promptLicense();
    expect(result).toBe("owned");
    expect(mockClose).toHaveBeenCalled();
  });

  it("returns 'cc-educational' when user selects option 2", async () => {
    mockQuestion.mockImplementation((_prompt: string, cb: (answer: string) => void) => {
      cb("2");
    });

    const result = await promptLicense();
    expect(result).toBe("cc-educational");
    expect(mockClose).toHaveBeenCalled();
  });

  it("returns 'public-domain' when user selects option 3", async () => {
    mockQuestion.mockImplementation((_prompt: string, cb: (answer: string) => void) => {
      cb("3");
    });

    const result = await promptLicense();
    expect(result).toBe("public-domain");
    expect(mockClose).toHaveBeenCalled();
  });

  it("returns 'personal-use-only' when user selects option 4", async () => {
    mockQuestion.mockImplementation((_prompt: string, cb: (answer: string) => void) => {
      cb("4");
    });

    const result = await promptLicense();
    expect(result).toBe("personal-use-only");
    expect(mockClose).toHaveBeenCalled();
  });

  it("accepts license value directly (e.g., 'owned')", async () => {
    mockQuestion.mockImplementation((_prompt: string, cb: (answer: string) => void) => {
      cb("owned");
    });

    const result = await promptLicense();
    expect(result).toBe("owned");
  });

  it("re-prompts on invalid input then accepts valid input", async () => {
    let callCount = 0;
    mockQuestion.mockImplementation((_prompt: string, cb: (answer: string) => void) => {
      callCount++;
      if (callCount === 1) {
        cb("invalid");
      } else {
        cb("2");
      }
    });

    const result = await promptLicense();
    expect(result).toBe("cc-educational");
    expect(mockQuestion).toHaveBeenCalledTimes(2);
  });

  it("trims whitespace from user input", async () => {
    mockQuestion.mockImplementation((_prompt: string, cb: (answer: string) => void) => {
      cb("  3  ");
    });

    const result = await promptLicense();
    expect(result).toBe("public-domain");
  });
});
