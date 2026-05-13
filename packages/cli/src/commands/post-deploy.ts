import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { getDataDir } from "../utils/local-store.js";
import { syncPush } from "./sync-push.js";

/**
 * Checks if the local data/ directory has meaningful content
 * (JSON files or binary files beyond .gitkeep placeholders).
 */
async function hasLocalData(): Promise<boolean> {
  const dataDir = await getDataDir();

  // Recursively check for any real files (not .gitkeep)
  return hasFilesRecursive(dataDir);
}

async function hasFilesRecursive(dir: string): Promise<boolean> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return false;
  }

  for (const entry of entries) {
    if (entry.name === ".gitkeep") continue;

    const fullPath = join(dir, entry.name);

    if (entry.isDirectory()) {
      const found = await hasFilesRecursive(fullPath);
      if (found) return true;
    } else if (entry.isFile()) {
      return true;
    }
  }

  return false;
}

/**
 * Post-deploy hook: checks for local data and runs sync-push if content exists.
 * Intended to be run automatically after `cdk deploy`.
 */
export async function postDeploy(): Promise<void> {
  const chalk = (await import("chalk")).default;

  console.log(chalk.bold("\n🚀 Post-Deploy Hook\n"));

  const hasData = await hasLocalData();

  if (!hasData) {
    console.log(
      chalk.yellow("No local data found, skipping sync-push.\n")
    );
    return;
  }

  console.log(
    chalk.cyan("Local data detected — running sync-push to import into AWS...\n")
  );

  await syncPush({
    incremental: true,
    force: false,
  });
}

// --- Run as script ---

const isDirectExecution =
  process.argv[1] &&
  (process.argv[1].endsWith("post-deploy.ts") ||
    process.argv[1].endsWith("post-deploy.js"));

if (isDirectExecution) {
  postDeploy().catch(async (error) => {
    const chalk = (await import("chalk")).default;
    console.error(
      chalk.red(`\n❌ Post-deploy failed: ${(error as Error).message}\n`)
    );
    process.exit(1);
  });
}
