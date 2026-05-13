import { readFile, writeFile, readdir, mkdir, stat, access } from "node:fs/promises";
import { join, relative, resolve, dirname } from "node:path";

/**
 * Local data store helpers.
 *
 * The data directory lives at the project root under `data/`.
 * Project root is detected by walking up from this file until we find
 * a directory that contains both `data/` and `package.json` with the
 * monorepo name.
 */

// --- Project Root Detection ---

let cachedProjectRoot: string | undefined;

/**
 * Finds the project root by walking up from the current file's directory
 * until a directory containing a `data/` folder is found.
 */
export async function findProjectRoot(): Promise<string> {
  if (cachedProjectRoot) return cachedProjectRoot;

  let current = resolve(__dirname);

  // Walk up at most 10 levels to avoid infinite loops
  for (let i = 0; i < 10; i++) {
    const dataPath = join(current, "data");
    const pkgPath = join(current, "package.json");

    const hasData = await exists(dataPath);
    const hasPkg = await exists(pkgPath);

    if (hasData && hasPkg) {
      cachedProjectRoot = current;
      return current;
    }

    const parent = dirname(current);
    if (parent === current) break; // reached filesystem root
    current = parent;
  }

  throw new Error(
    "Could not find project root (directory containing data/ and package.json)"
  );
}

/**
 * Resets the cached project root. Useful for testing.
 */
export function resetProjectRootCache(): void {
  cachedProjectRoot = undefined;
}

/**
 * Overrides the project root. Useful for testing.
 */
export function setProjectRoot(root: string): void {
  cachedProjectRoot = root;
}

// --- Directory Path Helpers ---

/**
 * Returns the root `data/` directory path.
 */
export async function getDataDir(): Promise<string> {
  const root = await findProjectRoot();
  return join(root, "data");
}

/**
 * Returns the `data/content/` directory path.
 */
export async function getContentDir(): Promise<string> {
  return join(await getDataDir(), "content");
}

/**
 * Returns the `data/content/media/` directory path.
 */
export async function getMediaDir(): Promise<string> {
  return join(await getDataDir(), "content", "media");
}

/**
 * Returns the `data/recordings/` directory path.
 */
export async function getRecordingsDir(): Promise<string> {
  return join(await getDataDir(), "recordings");
}

/**
 * Returns the `data/tts-cache/` directory path.
 */
export async function getTtsCacheDir(): Promise<string> {
  return join(await getDataDir(), "tts-cache");
}

/**
 * Returns the `data/scores/` directory path.
 */
export async function getScoresDir(): Promise<string> {
  return join(await getDataDir(), "scores");
}

/**
 * Returns the `data/exercises/` directory path.
 */
export async function getExercisesDir(): Promise<string> {
  return join(await getDataDir(), "exercises");
}

/**
 * Returns the `data/translations/` directory path.
 */
export async function getTranslationsDir(): Promise<string> {
  return join(await getDataDir(), "translations");
}

/**
 * Returns the `data/config/` directory path.
 */
export async function getConfigDir(): Promise<string> {
  return join(await getDataDir(), "config");
}

// --- File Operations ---

/**
 * Reads and parses a JSON file.
 * @throws if the file does not exist or contains invalid JSON.
 */
export async function readJsonFile<T = unknown>(filePath: string): Promise<T> {
  const content = await readFile(filePath, "utf-8");
  return JSON.parse(content) as T;
}

/**
 * Writes data as formatted JSON. Creates parent directories if needed.
 */
export async function writeJsonFile(filePath: string, data: unknown): Promise<void> {
  await ensureDir(dirname(filePath));
  const content = JSON.stringify(data, null, 2) + "\n";
  await writeFile(filePath, content, "utf-8");
}

/**
 * Lists all `.json` files in a directory recursively.
 * Returns absolute paths.
 */
export async function listJsonFiles(dir: string): Promise<string[]> {
  return listFilesRecursive(dir, (name) => name.endsWith(".json"));
}

/**
 * Lists all non-`.json` files in a directory recursively (binary/media files).
 * Returns absolute paths.
 */
export async function listBinaryFiles(dir: string): Promise<string[]> {
  return listFilesRecursive(dir, (name) => !name.endsWith(".json"));
}

/**
 * Creates a directory recursively if it doesn't exist.
 */
export async function ensureDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true });
}

/**
 * Checks if a file or directory exists.
 */
export async function fileExists(filePath: string): Promise<boolean> {
  return exists(filePath);
}

/**
 * Returns the path relative to the data directory.
 * Useful for mapping local paths to S3 keys.
 */
export async function getRelativePath(absolutePath: string): Promise<string> {
  const dataDir = await getDataDir();
  return relative(dataDir, absolutePath);
}

// --- Internal Helpers ---

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function listFilesRecursive(
  dir: string,
  filter: (name: string) => boolean
): Promise<string[]> {
  const results: string[] = [];

  const dirExists = await exists(dir);
  if (!dirExists) return results;

  const entries = await readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);

    if (entry.isDirectory()) {
      const nested = await listFilesRecursive(fullPath, filter);
      results.push(...nested);
    } else if (entry.isFile() && filter(entry.name)) {
      // Skip .gitkeep files
      if (entry.name === ".gitkeep") continue;
      results.push(fullPath);
    }
  }

  return results;
}
