import { createInterface } from "node:readline";
import type { LicenseType } from "../commands/import-content.js";

/**
 * Interactive CLI prompt utility for the import-content command.
 *
 * Uses Node.js readline interface — no additional dependencies required.
 * Only invoked when running interactively (not in tests).
 */

interface LicenseOption {
  key: string;
  value: LicenseType;
  description: string;
}

const LICENSE_OPTIONS: LicenseOption[] = [
  { key: "1", value: "owned", description: "You own this content or have full rights" },
  { key: "2", value: "cc-educational", description: "Creative Commons / free for educational use" },
  { key: "3", value: "public-domain", description: "Public domain (e.g., government records)" },
  { key: "4", value: "personal-use-only", description: "Personal use only — NOT redistributable" },
];

/**
 * Prompts the user to select a license classification interactively.
 *
 * Displays available options with descriptions and reads user input from stdin.
 * Returns the selected LicenseType.
 *
 * @returns The selected license type
 */
export async function promptLicense(): Promise<LicenseType> {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const question = (prompt: string): Promise<string> =>
    new Promise((resolve) => {
      rl.question(prompt, (answer) => {
        resolve(answer.trim());
      });
    });

  console.log("\n📋 Select a license classification for this content:\n");
  for (const opt of LICENSE_OPTIONS) {
    console.log(`  ${opt.key}) ${opt.value} — ${opt.description}`);
  }
  console.log("");

  let selected: LicenseType | undefined;

  while (!selected) {
    const answer = await question("Enter choice (1-4): ");

    const match = LICENSE_OPTIONS.find((opt) => opt.key === answer || opt.value === answer);
    if (match) {
      selected = match.value;
    } else {
      console.log("  Invalid selection. Please enter 1, 2, 3, or 4.");
    }
  }

  rl.close();
  return selected;
}
