const fs = require('fs');
const path = require('path');

const contentDir = path.join(__dirname, '..', 'data', 'content');
const outputPath = path.join(__dirname, '..', 'data', 'vocabulary-seed.json');

const files = fs.readdirSync(contentDir).filter(f => f.endsWith('.json'));
const seen = new Map(); // lowercase german -> entry

for (const file of files) {
  const data = JSON.parse(fs.readFileSync(path.join(contentDir, file), 'utf-8'));
  const contentId = data.contentItem?.id || file.replace('.json', '');
  for (const seg of data.segments || []) {
    for (const w of seg.words || []) {
      if (!w.english?.trim()) continue;
      const key = w.german.toLowerCase().replace(/[.,!?;:]/g, '');
      if (seen.has(key)) continue;
      const entry = { german: w.german, english: w.english, contentId };
      if (w.ipa) entry.ipa = w.ipa;
      seen.set(key, entry);
    }
  }
}

const result = Array.from(seen.values());
fs.writeFileSync(outputPath, JSON.stringify(result, null, 2));
console.log(`Extracted ${result.length} unique words from ${files.length} content files.`);
