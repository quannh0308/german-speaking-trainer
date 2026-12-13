import { describe, it, expect } from 'vitest';
import { isDrillAnswerCorrect } from './drill-answer';

describe('isDrillAnswerCorrect', () => {
  it('ignores the full stop, commas, case and extra spaces', () => {
    expect(isDrillAnswerCorrect('Ich komme aus Spanien', 'Ich komme aus Spanien.')).toBe(true);
    expect(isDrillAnswerCorrect('ja ,  ich komme', 'Ja, ich komme!')).toBe(true);
    expect(isDrillAnswerCorrect('Grüße', 'grüße')).toBe(true);
  });

  it('still rejects a wrong word order, a wrong word and an empty answer', () => {
    expect(isDrillAnswerCorrect('Ich aus Spanien komme', 'Ich komme aus Spanien.')).toBe(false);
    expect(isDrillAnswerCorrect('Ich kommt aus Spanien', 'Ich komme aus Spanien.')).toBe(false);
    expect(isDrillAnswerCorrect('', '.')).toBe(false);
  });
});
