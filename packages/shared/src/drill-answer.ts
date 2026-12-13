export function normalizeDrillAnswer(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isDrillAnswerCorrect(answer: string, correctAnswer: string): boolean {
  return normalizeDrillAnswer(answer) !== '' && normalizeDrillAnswer(answer) === normalizeDrillAnswer(correctAnswer);
}
