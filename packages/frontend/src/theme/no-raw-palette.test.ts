import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..');
const RAW_PALETTE =
  /(?<![\w-])(?:[a-z0-9-]+:)*(?:(?:text|border|ring|divide|placeholder|outline|fill|stroke)-(?:gray|slate|zinc|neutral|stone|indigo|violet|green|emerald|yellow|amber|orange|red|rose|blue|sky)-\d{2,3}|bg-(?:indigo|violet|green|emerald|yellow|amber|orange|red|rose|blue|sky)-\d{2,3}|bg-(?:gray|slate|zinc)-(?:50|100|200|300|400|500|600)|bg-white(?![\w/-])|dark:[a-z-]+)(?![\w-])/;

function listSources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return listSources(path);
    return /\.(tsx|ts)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

describe('theme tokens', () => {
  it('UI code uses theme tokens, not raw palette colours or dark: variants', () => {
    const offenders = listSources(SRC).flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .map((line, i) => ({ line, i }))
        .filter(({ line }) => RAW_PALETTE.test(line))
        .map(({ line, i }) => `${file.replace(SRC, 'src')}:${i + 1}: ${line.trim().slice(0, 100)}`),
    );
    expect(offenders).toEqual([]);
  });
});
