import { Command } from "commander";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { downloadMedia } from "../utils/media-download.js";
import { extractAudio } from "../utils/audio-extract.js";
import { transcribeAudio, parseTranscriptFile, type TranscriptionResult } from "../utils/transcription.js";
import { generateImportTranslations, type TranslatedImportSegment } from "../utils/translation.js";
import { extractThumbnail } from "../utils/thumbnail.js";
import { promptLicense } from "../utils/prompt.js";
import { storeImportedContent } from "../utils/import-store.js";
import { detectImporter, type DetectedImporter } from "../importers/index.js";

// --- Types ---

export type LicenseType = "owned" | "cc-educational" | "public-domain" | "personal-use-only";
export type TopicCategory = "political" | "science" | "daily" | "travel" | "food" | "sports" | "culture" | "technology";
export type DifficultyLevel = "beginner" | "intermediate" | "advanced";

export interface ImportContentOptions {
  url?: string;
  file?: string;
  transcript?: string;
  license?: LicenseType;
  topic: TopicCategory;
  difficulty: DifficultyLevel;
  title?: string;
  sourceAttribution?: string;
}

export interface ImportResult {
  contentId: string;
  title: string;
  mediaType: "video" | "audio-with-image";
  license: LicenseType;
  topic: TopicCategory;
  difficulty: DifficultyLevel;
  segmentsCount: number;
  thumbnailPath: string;
}

// --- Validation ---

const VALID_LICENSES: LicenseType[] = ["owned", "cc-educational", "public-domain", "personal-use-only"];
const VALID_TOPICS: TopicCategory[] = ["political", "science", "daily", "travel", "food", "sports", "culture", "technology"];
const VALID_DIFFICULTIES: DifficultyLevel[] = ["beginner", "intermediate", "advanced"];

/**
 * Validates that either --url or --file is provided, and that enum options are valid.
 * Throws an error with a descriptive message if validation fails.
 * Returns true if license needs to be prompted interactively.
 */
export function validateOptions(options: ImportContentOptions): { needsLicensePrompt: boolean } {
  if (!options.url && !options.file) {
    throw new Error("Either --url or --file must be provided.");
  }

  if (options.url && options.file) {
    throw new Error("Provide either --url or --file, not both.");
  }

  let needsLicensePrompt = false;

  if (!options.license) {
    needsLicensePrompt = true;
  } else if (!VALID_LICENSES.includes(options.license)) {
    throw new Error(
      `Invalid license type "${options.license}". Must be one of: ${VALID_LICENSES.join(", ")}`
    );
  }

  if (!VALID_TOPICS.includes(options.topic)) {
    throw new Error(
      `Invalid topic "${options.topic}". Must be one of: ${VALID_TOPICS.join(", ")}`
    );
  }

  if (!VALID_DIFFICULTIES.includes(options.difficulty)) {
    throw new Error(
      `Invalid difficulty "${options.difficulty}". Must be one of: ${VALID_DIFFICULTIES.join(", ")}`
    );
  }

  return { needsLicensePrompt };
}

// --- Import Pipeline (placeholder) ---

/**
 * Executes the content import pipeline.
 * Steps:
 * 1. Download media (if URL) or resolve local file (task 5.2)
 * 2. Extract audio track from video (ffmpeg) — task 5.3
 * 3. Transcribe audio or parse provided transcript — task 5.4
 * 4. Generate English translations (Bedrock) — task 5.5
 * 5. Extract/generate thumbnail — task 5.6
 * 6. Store assets in Local_Store and Remote_Store — task 5.8
 */
export async function importContent(options: ImportContentOptions): Promise<ImportResult> {
  const contentId = `import-${Date.now()}`;
  const source = options.url ?? options.file!;

  // Step 1: Download media or resolve local file
  const outputDir = join(tmpdir(), "german-trainer-import", contentId);
  mkdirSync(outputDir, { recursive: true });

  const { filePath, isVideo } = await downloadMedia(source, outputDir, {
    isLocalFile: !!options.file,
  });

  // Step 2: Extract audio track from video (or copy if already audio)
  const audioPath = await extractAudio(filePath, outputDir);

  // Step 3: Transcription — use provided transcript or auto-transcribe
  let transcription: TranscriptionResult;
  if (options.transcript) {
    transcription = await parseTranscriptFile(options.transcript);
  } else {
    transcription = await transcribeAudio(audioPath);
  }

  // Step 4: Generate English translations for each segment via Bedrock
  const translatedSegments: TranslatedImportSegment[] =
    await generateImportTranslations(transcription.segments);

  // Step 5: Extract or generate thumbnail
  const thumbnailPath = await extractThumbnail({
    filePath,
    outputDir,
    isVideo,
    topic: options.topic,
    title: options.title ?? `Imported content from ${source}`,
  });

  // Step 6: Store assets in Local_Store and Remote_Store
  const title = options.title ?? `Imported content from ${source}`;
  const sourceAttribution = options.sourceAttribution
    ?? (options.url ? new URL(options.url).hostname : "local-file");

  await storeImportedContent({
    contentId,
    title,
    topic: options.topic,
    difficulty: options.difficulty,
    mediaType: isVideo ? "video" : "audio-with-image",
    license: options.license!,
    sourceAttribution,
    mediaFilePath: filePath,
    thumbnailPath,
    segments: translatedSegments,
  });

  return {
    contentId,
    title,
    mediaType: isVideo ? "video" : "audio-with-image",
    license: options.license!,
    topic: options.topic,
    difficulty: options.difficulty,
    segmentsCount: translatedSegments.length,
    thumbnailPath,
  };
}

// --- CLI Command Definition ---

const program = new Command();

program
  .name("import-content")
  .description("Import external media content into the German Speaking Trainer content library")
  .option("--url <media-url>", "URL to download media from (YouTube, DW, Bundestag, direct URL)")
  .option("--file <local-path>", "Local file path to import")
  .option("--transcript <path>", "Path to a transcript file (optional)")
  .option(
    "--license <type>",
    "License classification: owned, cc-educational, public-domain, personal-use-only"
  )
  .option("--topic <topic>", "Topic category: political, science, daily")
  .option("--difficulty <level>", "Difficulty level: beginner, intermediate, advanced")
  .option("--title <title>", "Optional title for the content")
  .action(async (opts) => {
    const chalk = (await import("chalk")).default;
    const ora = (await import("ora")).default;

    const options: ImportContentOptions = {
      url: opts.url,
      file: opts.file,
      transcript: opts.transcript,
      license: opts.license,
      topic: opts.topic,
      difficulty: opts.difficulty,
      title: opts.title,
    };

    let needsLicensePrompt = false;
    try {
      const result = validateOptions(options);
      needsLicensePrompt = result.needsLicensePrompt;
    } catch (error) {
      console.error(chalk.red(`\n❌ ${(error as Error).message}\n`));
      process.exit(1);
    }

    // Detect source-specific importer based on URL pattern
    let detected: DetectedImporter | null = null;
    if (options.url) {
      try {
        detected = await detectImporter(options.url);
      } catch {
        // Detection failed — fall through to normal flow
      }
    }

    if (detected) {
      // Auto-set license and sourceAttribution from importer
      options.license = detected.license;
      options.sourceAttribution = detected.sourceAttribution;
      if (detected.title && !options.title) {
        options.title = detected.title;
      }

      // Print warning if present (e.g., YouTube non-commercial notice)
      if (detected.warning) {
        console.log(chalk.yellow(`\n${detected.warning}\n`));
      }

      console.log(
        chalk.dim(`  Detected source: ${detected.source} — license auto-set to "${detected.license}"`)
      );
      needsLicensePrompt = false;
    }

    // Prompt for license interactively if not provided via flag and not auto-detected
    if (needsLicensePrompt) {
      options.license = await promptLicense();
    }

    const source = options.url ?? options.file!;
    console.log(chalk.bold("\n📦 Import Content — Adding media to content library\n"));
    console.log(`  Source:     ${chalk.cyan(source)}`);
    console.log(`  License:    ${chalk.yellow(options.license!)}`);
    console.log(`  Topic:      ${options.topic}`);
    console.log(`  Difficulty: ${options.difficulty}`);
    if (options.transcript) {
      console.log(`  Transcript: ${options.transcript}`);
    }
    if (options.title) {
      console.log(`  Title:      ${options.title}`);
    }
    console.log("");

    const spinner = ora("Importing content...").start();

    try {
      const result = await importContent(options);
      spinner.succeed("Content imported successfully");

      console.log(chalk.green("\n✅ Import complete!\n"));
      console.log(`  Content ID:  ${chalk.cyan(result.contentId)}`);
      console.log(`  Title:       ${result.title}`);
      console.log(`  Media Type:  ${result.mediaType}`);
      console.log(`  License:     ${result.license}`);
      console.log(`  Segments:    ${result.segmentsCount}`);
      console.log("");
    } catch (error) {
      spinner.fail("Import failed");
      console.error(chalk.red(`\n❌ Import failed: ${(error as Error).message}\n`));
      process.exit(1);
    }
  });

// --- Run as script ---

const isDirectExecution =
  process.argv[1] &&
  (process.argv[1].endsWith("import-content.ts") ||
    process.argv[1].endsWith("import-content.js"));

if (isDirectExecution) {
  program.parse(process.argv);
}

export { program as importContentCommand };
