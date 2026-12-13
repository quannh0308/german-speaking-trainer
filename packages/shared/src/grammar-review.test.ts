import { describe, it, expect } from 'vitest';
import { readGrammarReview, verbEnding } from './grammar-review';

const LESSON = ['Die Wissenschaft studiert die Natur.', 'Wasser besteht aus Wasserstoff und Sauerstoff.'];

const GOOD = {
  rule: { title: 'Subject, verb, object', summary: 'The verb comes second.', example: 'Die Wissenschaft studiert die Natur.', exampleEnglish: 'Science studies nature.' },
  sentences: [
    {
      german: 'Die Wissenschaft studiert die Natur.',
      english: 'Science studies nature.',
      parts: [{ text: 'Die Wissenschaft', role: 'subject' }, { text: 'studiert', role: 'verb' }, { text: 'die Natur', role: 'accusative' }],
      note: 'die Natur is the accusative object.',
    },
    { german: 'Ein ganz anderer Satz.', english: '', parts: [], note: '' },
  ],
  verbs: [{ infinitive: 'geben', english: 'to give', irregular: true, forms: { ich: 'gebe', du: 'gibst', er_sie_es: 'gibt', wir: 'geben', ihr: 'gebt', sie_Sie: 'geben' } }],
  mistakes: [
    { wrong: 'Die Sonne geben uns Licht.', right: 'Die Sonne gibt uns Licht.', why: 'die Sonne is one thing: gibt.' },
    { wrong: 'Same.', right: 'same', why: 'no real mistake' },
  ],
};

describe('readGrammarReview', () => {
  it('keeps lesson sentences, normalises person keys and drops invented sentences and fake mistakes', () => {
    const review = readGrammarReview(GOOD, LESSON)!;
    expect(review.version).toBe(2);
    expect(review.sentences.map(s => s.german)).toEqual(['Die Wissenschaft studiert die Natur.']);
    expect(review.sentences[0].parts).toHaveLength(3);
    expect(review.verbs[0].forms['er/sie/es']).toBe('gibt');
    expect(review.verbs[0].forms['sie/Sie']).toBe('geben');
    expect(review.mistakes).toHaveLength(1);
  });

  it('drops sentence parts that do not add up to the sentence', () => {
    const raw = { ...GOOD, sentences: [{ ...GOOD.sentences[0], parts: [{ text: 'Die Wissenschaft', role: 'subject' }] }] };
    expect(readGrammarReview(raw, LESSON)!.sentences[0].parts).toEqual([]);
  });

  it('maps unknown roles to other and drops verbs with missing forms', () => {
    const raw = {
      ...GOOD,
      sentences: [{ ...GOOD.sentences[0], parts: [{ text: 'Die Wissenschaft studiert', role: 'nominative-verb' }, { text: 'die Natur', role: 'accusative' }] }],
      verbs: [{ infinitive: 'sein', forms: { ich: 'bin' } }],
    };
    const review = readGrammarReview(raw, LESSON)!;
    expect(review.sentences[0].parts[0].role).toBe('other');
    expect(review.verbs).toEqual([]);
  });

  it('caps long text and rejects data without a rule', () => {
    const long = Array.from({ length: 40 }, () => 'word').join(' ');
    const review = readGrammarReview({ ...GOOD, rule: { ...GOOD.rule, summary: long } }, LESSON)!;
    expect(review.rule.summary.split(' ')).toHaveLength(25);
    expect(readGrammarReview({ sentences: [] }, LESSON)).toBeNull();
  });
});

describe('verbEnding', () => {
  it('splits regular forms into stem and ending', () => {
    expect(verbEnding('brauchen', 'brauchst')).toEqual({ stem: 'brauch', ending: 'st' });
    expect(verbEnding('studieren', 'studiert')).toEqual({ stem: 'studier', ending: 't' });
  });

  it('treats a changed stem as one highlighted form', () => {
    expect(verbEnding('geben', 'gibst')).toEqual({ stem: 'gibst', ending: '' });
  });
});
