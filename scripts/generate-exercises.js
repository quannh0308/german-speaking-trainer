#!/usr/bin/env node
/**
 * Pre-generate exercise sets for all content items.
 * Deterministic generation — no AI needed.
 * Outputs: data/exercises/{contentId}.json
 */

const fs = require('fs');
const path = require('path');

const CONTENT_DIR = path.resolve(__dirname, '../data/content');
const OUTPUT_DIR = path.resolve(__dirname, '../data/exercises');

// Ensure output dir exists
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

// Load all content files
const contentFiles = fs.readdirSync(CONTENT_DIR).filter(f => f.endsWith('.json'));
const allContent = contentFiles.map(f => {
  const raw = JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, f), 'utf8'));
  return raw;
});

// Build a global word bank for distractors (german -> english)
const globalWords = new Map();
for (const content of allContent) {
  for (const seg of content.segments || []) {
    for (const w of seg.words || []) {
      if (w.english && w.german && w.german.length > 2) {
        globalWords.set(w.german.replace(/[.,!?]/g, ''), w.english);
      }
    }
  }
}
const wordEntries = [...globalWords.entries()]; // [german, english][]

// Common German translations for distractors when word bank is thin
const fallbackDistractors = ['House', 'Tree', 'Water', 'Book', 'Street', 'Day', 'Night', 'Child', 'Door', 'Time'];

function pickRandom(arr, n, exclude = []) {
  const filtered = arr.filter(x => !exclude.includes(x));
  const shuffled = filtered.sort(() => Math.random() - 0.5);
  return shuffled.slice(0, n);
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function generateVocabExercise(word, contentId) {
  const correct = word.english;
  // Get distractors from global word bank
  const otherEnglish = wordEntries
    .filter(([g, e]) => e !== correct && e.length > 0)
    .map(([, e]) => e);
  let distractors = pickRandom(otherEnglish, 3);
  // Fill from fallback if needed
  while (distractors.length < 3) {
    const fb = pickRandom(fallbackDistractors, 3 - distractors.length, [correct, ...distractors]);
    distractors.push(...fb);
  }
  const options = shuffle([correct, ...distractors.slice(0, 3)]);
  return {
    id: `vocab-${contentId}-${word.german.toLowerCase().replace(/[^a-zäöüß]/g, '')}`,
    type: 'vocabulary',
    question: `What does "${word.german}" mean?`,
    options,
    correctAnswer: correct,
  };
}

function generateFillBlankExercise(segment, contentId, segIdx, wordIdx) {
  const words = segment.germanText.split(/\s+/);
  if (words.length < 3) return null;
  // Pick a content word (skip short ones)
  const candidates = words.filter(w => w.replace(/[.,!?]/g, '').length > 3);
  if (candidates.length === 0) return null;
  const target = candidates[wordIdx % candidates.length];
  const cleanTarget = target.replace(/[.,!?]/g, '');
  const sentence = segment.germanText.replace(target, '___');
  // Get distractors from other words in all content
  const otherWords = wordEntries
    .map(([g]) => g)
    .filter(g => g !== cleanTarget && g.length > 2);
  let distractors = pickRandom(otherWords, 2);
  const options = shuffle([cleanTarget, ...distractors]);
  return {
    id: `fill-${contentId}-s${segIdx}-w${wordIdx}`,
    type: 'fill-blank',
    question: sentence,
    options,
    correctAnswer: cleanTarget,
  };
}

function generateTranslationExercise(segment, contentId, segIdx) {
  return {
    id: `trans-${contentId}-s${segIdx}`,
    type: 'listening', // reuse 'listening' type for translation (matches UI)
    question: `Translate to German: "${segment.englishTranslation}"`,
    options: undefined,
    correctAnswer: segment.germanText,
  };
}

let generated = 0;

for (const content of allContent) {
  const contentId = (content.contentItem?.id) || 
    (content.contentItem?.pk || content.contentItem?.PK || '').replace('CONTENT#', '');
  
  if (!contentId || !content.segments || content.segments.length === 0) continue;

  const segments = content.segments;
  
  // Collect words with translations from this content
  const wordsWithTranslation = [];
  for (const seg of segments) {
    for (const w of seg.words || []) {
      if (w.english && w.english.length > 0 && w.german.replace(/[.,!?]/g, '').length > 2) {
        wordsWithTranslation.push(w);
      }
    }
  }

  // Generate 2 sets
  const sets = [];
  for (let setNum = 0; setNum < 2; setNum++) {
    const exercises = [];

    // Vocabulary: pick 3-4 words
    const vocabWords = pickRandom(wordsWithTranslation, Math.min(4, wordsWithTranslation.length));
    for (const w of vocabWords) {
      exercises.push(generateVocabExercise(w, contentId));
    }

    // Fill-blank: 2 from different segments
    const segIndices = pickRandom([...Array(segments.length).keys()], Math.min(2, segments.length));
    for (const si of segIndices) {
      const ex = generateFillBlankExercise(segments[si], contentId, si, setNum);
      if (ex) exercises.push(ex);
    }

    // Translation: 1 sentence
    const transSeg = segments[(setNum * 2) % segments.length];
    if (transSeg) {
      exercises.push(generateTranslationExercise(transSeg, contentId, (setNum * 2) % segments.length));
    }

    if (exercises.length > 0) {
      sets.push({ setId: `set-${setNum + 1}`, exercises });
    }
  }

  if (sets.length > 0) {
    const output = { contentId, sets };
    fs.writeFileSync(
      path.join(OUTPUT_DIR, `${contentId}.json`),
      JSON.stringify(output, null, 2)
    );
    generated++;
  }
}

console.log(`Generated exercises for ${generated}/${allContent.length} content items`);
console.log(`Output: ${OUTPUT_DIR}`);
