import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { render, screen } from '@testing-library/react';
import { GrammarReviewView } from './GrammarReview';
import type { GrammarReview } from '@german-trainer/shared';

const DATA: GrammarReview = {
  version: 2,
  rule: { title: 'Verb in second place', summary: 'In a statement the verb is the second part.', example: 'Die Sonne gibt uns Licht.', exampleEnglish: 'The sun gives us light.' },
  sentences: [{
    german: 'Die Sonne gibt uns Licht.',
    english: 'The sun gives us light.',
    parts: [
      { text: 'Die Sonne', role: 'subject' }, { text: 'gibt', role: 'verb' }, { text: 'uns', role: 'dative' }, { text: 'Licht', role: 'accusative' },
    ],
    note: 'uns is dative: to whom.',
  }],
  verbs: [{ infinitive: 'geben', english: 'to give', irregular: true, forms: { ich: 'gebe', du: 'gibst', 'er/sie/es': 'gibt', wir: 'geben', ihr: 'gebt', 'sie/Sie': 'geben' } }],
  mistakes: [{ wrong: 'Die Sonne geben uns Licht.', right: 'Die Sonne gibt uns Licht.', why: 'One sun: gibt.' }],
};

describe('GrammarReviewView', () => {
  it('shows sentence parts as coloured chips with a legend, verbs in person order and mistakes', () => {
    render(createElement(GrammarReviewView, { data: DATA, onContinue: () => {} }));
    expect(screen.getByText(/Verb in second place/)).toBeTruthy();
    expect(screen.getByTitle('dative').textContent).toBe('uns');
    expect(screen.getByLabelText('Colour legend').textContent).toBe('subjectverbdativeaccusative');
    const persons = Array.from(document.querySelectorAll('tbody td.w-16')).map(td => td.textContent);
    expect(persons).toEqual(['ich', 'wir', 'du', 'ihr', 'er/sie/es', 'sie/Sie']);
    expect(screen.getByText('stem change')).toBeTruthy();
    expect(screen.getByText('Die Sonne geben uns Licht.').className).toContain('line-through');
  });
});
