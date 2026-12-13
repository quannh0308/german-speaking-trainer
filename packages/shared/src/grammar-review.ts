import { PERSONS, SENTENCE_ROLES } from './model/drill';
import type { GrammarReview, Person, SentenceRole } from './model/drill';

export const GRAMMAR_REVIEW_LIMITS = { sentences: 3, verbs: 2, mistakes: 2, summaryWords: 25, noteWords: 15, whyWords: 15 };

export function grammarReviewPrompt(sentences: string[], level: string): string {
  return `You are a careful German teacher. A ${level} learner just practised these sentences:

${sentences.map((s, i) => `${i + 1}. ${s}`).join('\n')}

Write a SHORT grammar review. Return ONLY valid JSON, no markdown:
{
  "rule": {"title": "max 6 words", "summary": "one sentence, max 25 words", "example": "a sentence FROM THE LIST", "exampleEnglish": "its translation"},
  "sentences": [{"german": "a sentence FROM THE LIST, unchanged", "english": "translation",
                 "parts": [{"text": "Die Wissenschaft", "role": "subject"}, {"text": "studiert", "role": "verb"}, {"text": "die Natur", "role": "accusative"}],
                 "note": "max 15 words: the one thing to notice"}],
  "verbs": [{"infinitive": "geben", "english": "to give", "irregular": true,
             "forms": {"ich": "gebe", "du": "gibst", "er/sie/es": "gibt", "wir": "geben", "ihr": "gebt", "sie/Sie": "geben"}}],
  "mistakes": [{"wrong": "Die Sonne geben uns Licht.", "right": "Die Sonne gibt uns Licht.", "why": "max 15 words"}]
}

Rules:
- One rule only: the most useful grammar point in these sentences for a ${level} learner.
- 2-3 sentences, copied exactly from the list. "parts" must cover the whole sentence in order, without the final punctuation.
- Roles: subject, verb (every verb part, also separable prefixes and modal + infinitive), accusative, dative, time, place, other.
  A noun phrase after a preposition takes the case the preposition requires (aus, mit, zu, bei, nach, von -> dative; für, durch, ohne -> accusative).
- 1-2 verbs from the sentences, the ones a learner most often gets wrong. "irregular" is true when the stem changes (du/er forms).
- 1-2 mistakes that real learners make with these sentences (wrong ending, wrong case, word order). Never invent odd sentences.
- Check every case label and every verb form twice. English for explanations, plain words, no grammar jargon beyond case names.`;
}

function clip(text: unknown, maxWords: number): string {
  const value = typeof text === 'string' ? text.trim() : '';
  const tokens = value.split(/\s+/).filter(Boolean);
  return tokens.length <= maxWords ? value : `${tokens.slice(0, maxWords).join(' ')}…`;
}

function bare(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

function readParts(raw: unknown, german: string): Array<{ text: string; role: SentenceRole }> {
  if (!Array.isArray(raw)) return [];
  const parts = raw
    .filter((p): p is { text: string; role: string } => typeof p?.text === 'string' && typeof p?.role === 'string')
    .map(p => ({ text: p.text.trim(), role: (SENTENCE_ROLES as readonly string[]).includes(p.role) ? (p.role as SentenceRole) : 'other' }))
    .filter(p => p.text);
  return bare(parts.map(p => p.text).join('')) === bare(german) ? parts : [];
}

function readForms(raw: unknown): Record<Person, string> | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const aliases: Record<Person, string[]> = {
    ich: ['ich'], du: ['du'], 'er/sie/es': ['er/sie/es', 'er_sie_es'], wir: ['wir'], ihr: ['ihr'], 'sie/Sie': ['sie/Sie', 'sie_Sie'],
  };
  const forms = {} as Record<Person, string>;
  for (const person of PERSONS) {
    const value = aliases[person].map(k => source[k]).find(v => typeof v === 'string' && v.trim());
    if (typeof value !== 'string') return null;
    forms[person] = value.trim();
  }
  return forms;
}

export function readGrammarReview(raw: unknown, lessonSentences: string[]): GrammarReview | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, any>;
  const known = new Set(lessonSentences.map(bare));

  const rule = data.rule ?? {};
  if (typeof rule.title !== 'string' || typeof rule.summary !== 'string') return null;

  const sentences = (Array.isArray(data.sentences) ? data.sentences : [])
    .filter((s: any) => typeof s?.german === 'string' && known.has(bare(s.german)))
    .slice(0, GRAMMAR_REVIEW_LIMITS.sentences)
    .map((s: any) => ({
      german: s.german.trim(),
      english: typeof s.english === 'string' ? s.english.trim() : '',
      parts: readParts(s.parts, s.german),
      note: clip(s.note, GRAMMAR_REVIEW_LIMITS.noteWords),
    }));

  const verbs = (Array.isArray(data.verbs) ? data.verbs : [])
    .map((v: any) => ({ v, forms: readForms(v?.forms ?? v?.conjugation) }))
    .filter(({ v, forms }: any) => typeof v?.infinitive === 'string' && forms)
    .slice(0, GRAMMAR_REVIEW_LIMITS.verbs)
    .map(({ v, forms }: any) => ({
      infinitive: v.infinitive.trim(),
      english: typeof v.english === 'string' ? v.english.trim() : '',
      irregular: v.irregular === true,
      forms,
    }));

  const mistakes = (Array.isArray(data.mistakes) ? data.mistakes : [])
    .filter((m: any) => typeof m?.wrong === 'string' && typeof m?.right === 'string' && bare(m.wrong) !== bare(m.right))
    .slice(0, GRAMMAR_REVIEW_LIMITS.mistakes)
    .map((m: any) => ({ wrong: m.wrong.trim(), right: m.right.trim(), why: clip(m.why, GRAMMAR_REVIEW_LIMITS.whyWords) }));

  const example = typeof rule.example === 'string' ? rule.example.trim() : '';
  return {
    version: 2,
    rule: {
      title: clip(rule.title, 8),
      summary: clip(rule.summary, GRAMMAR_REVIEW_LIMITS.summaryWords),
      example,
      exampleEnglish: typeof rule.exampleEnglish === 'string' ? rule.exampleEnglish.trim() : '',
    },
    sentences,
    verbs,
    mistakes,
  };
}

export function verbEnding(infinitive: string, form: string): { stem: string; ending: string } {
  const stem = infinitive.replace(/(e?n)$/, '');
  if (stem && form.startsWith(stem) && form.length > stem.length) {
    return { stem, ending: form.slice(stem.length) };
  }
  return { stem: form, ending: '' };
}
