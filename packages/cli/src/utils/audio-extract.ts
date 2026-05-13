import { execFile } from "node:child_process";
import { copyFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";

/**
 * Audio extraction utility for the CLI import tool.
 *
 * Handles two cases:
 * 1. Video files — spawns ffmpeg to extract the audio track as mp3
 * 2. Audio files (mp3, wav, ogg) — copies the file to the output directory
 *
 * Also provides audio duration measurement via ffprobe.
 */

const AUDIO_EXTENSIONS = [".mp3", ".wav", ".ogg"];

/**
 * Determines whether a file is already an audio file (no extraction needed).
 */
export function isAudioFile(filePath: string): boolean {
  const ext = extname(filePath).toLowerCase();
  return AUDIO_EXTENSIONS.includes(ext);
}

/**
 * Extracts the audio track from a video file as mp3 using ffmpeg.
 * If the input is already an audio file, copies it to the output directory.
 *
 * @param inputPath - Path to the input video or audio file
 * @param outputDir - Directory where the extracted audio will be saved
 * @returns Path to the extracted/copied audio file
 */
export async function extractAudio(inputPath: string, outputDir: string): Promise<string> {
  // If already an audio file, just copy it to the output directory
  if (isAudioFile(inputPath)) {
    const outputPath = join(outputDir, basename(inputPath));
    await copyFile(inputPath, outputPath);
    return outputPath;
  }

  // Extract audio from video using ffmpeg
  const outputFilename = basename(inputPath, extname(inputPath)) + ".mp3";
  const outputPath = join(outputDir, outputFilename);

  return new Promise<string>((resolve, reject) => {
    execFile(
      "ffmpeg",
      ["-i", inputPath, "-vn", "-acodec", "libmp3lame", "-q:a", "2", "-y", outputPath],
      { maxBuffer: 10 * 1024 * 1024 },
      (error, _stdout, stderr) => {
        if (error) {
          const message = stderr?.trim() || error.message;
          reject(new Error(`ffmpeg audio extraction failed: ${message}`));
          return;
        }

        resolve(outputPath);
      }
    );
  });
}

/**
 * Gets the duration of an audio or video file in milliseconds using ffprobe.
 *
 * @param filePath - Path to the audio or video file
 * @returns Duration in milliseconds
 */
export async function getAudioDuration(filePath: string): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    execFile(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        filePath,
      ],
      (error, stdout, stderr) => {
        if (error) {
          const message = stderr?.trim() || error.message;
          reject(new Error(`ffprobe failed: ${message}`));
          return;
        }

        const durationSeconds = parseFloat(stdout.trim());
        if (isNaN(durationSeconds)) {
          reject(new Error(`ffprobe returned invalid duration: "${stdout.trim()}"`));
          return;
        }

        // Convert seconds to milliseconds
        resolve(Math.round(durationSeconds * 1000));
      }
    );
  });
}
