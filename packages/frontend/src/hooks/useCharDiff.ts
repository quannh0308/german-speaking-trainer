export interface DiffChar {
  char: string;
  status: 'correct' | 'wrong' | 'missing' | 'extra';
  expected?: string;
  actual?: string;
}

/**
 * Character-level diff using Longest Common Subsequence.
 * Returns an array showing correct, wrong, missing, and extra characters.
 */
export function useCharDiff(expected: string, actual: string): DiffChar[] {
  return computeCharDiff(expected, actual);
}

export function computeCharDiff(expected: string, actual: string): DiffChar[] {
  const e = expected;
  const a = actual;
  const m = e.length;
  const n = a.length;

  // Build LCS table
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (e[i - 1] === a[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  // Backtrack to build diff
  const result: DiffChar[] = [];
  let i = m, j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && e[i - 1] === a[j - 1]) {
      result.unshift({ char: e[i - 1], status: 'correct' });
      i--; j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      result.unshift({ char: a[j - 1], status: 'extra', actual: a[j - 1] });
      j--;
    } else {
      result.unshift({ char: e[i - 1], status: 'missing', expected: e[i - 1] });
      i--;
    }
  }

  return result;
}
