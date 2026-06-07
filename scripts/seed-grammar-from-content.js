#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const contentDir = path.join(__dirname, '..', 'data', 'content');
const outFile = path.join(__dirname, '..', 'data', 'grammar', 'content-grammar-a1.json');

// Top 200 German nouns with articles
const NOUN_GENDERS = {
  Mann: 'der', Frau: 'die', Kind: 'das', Haus: 'das', Auto: 'das',
  Hund: 'der', Katze: 'die', Buch: 'das', Tisch: 'der', Stuhl: 'der',
  Tür: 'die', Fenster: 'das', Stadt: 'die', Land: 'das', Wasser: 'das',
  Brot: 'das', Milch: 'die', Kaffee: 'der', Tee: 'der', Bier: 'das',
  Wein: 'der', Apfel: 'der', Straße: 'die', Schule: 'die', Arbeit: 'die',
  Freund: 'der', Freundin: 'die', Lehrer: 'der', Arzt: 'der', Tag: 'der',
  Nacht: 'die', Morgen: 'der', Abend: 'der', Jahr: 'das', Monat: 'der',
  Woche: 'die', Stunde: 'die', Minute: 'die', Zeit: 'die', Geld: 'das',
  Markt: 'der', Platz: 'der', Park: 'der', Garten: 'der', Baum: 'der',
  Blume: 'die', Sonne: 'die', Mond: 'der', Stern: 'der', Himmel: 'der',
  Erde: 'die', Meer: 'das', See: 'der', Fluss: 'der', Berg: 'der',
  Wald: 'der', Weg: 'der', Brücke: 'die', Kirche: 'die', Museum: 'das',
  Kino: 'das', Theater: 'das', Restaurant: 'das', Hotel: 'das', Geschäft: 'das',
  Laden: 'der', Supermarkt: 'der', Bäckerei: 'die', Metzgerei: 'die',
  Küche: 'die', Zimmer: 'das', Schlafzimmer: 'das', Badezimmer: 'das',
  Wohnzimmer: 'das', Büro: 'das', Firma: 'die', Chef: 'der', Kollege: 'der',
  Kunde: 'der', Brief: 'der', Zeitung: 'die', Telefon: 'das', Computer: 'der',
  Handy: 'das', Fernseher: 'der', Radio: 'das', Musik: 'die', Film: 'der',
  Bild: 'das', Foto: 'das', Farbe: 'die', Kleid: 'das', Hemd: 'das',
  Hose: 'die', Schuh: 'der', Jacke: 'die', Mantel: 'der', Hut: 'der',
  Tasche: 'die', Schlüssel: 'der', Uhr: 'die', Brille: 'die', Zug: 'der',
  Bus: 'der', Fahrrad: 'das', Flugzeug: 'das', Schiff: 'das', Taxi: 'das',
  Bahnhof: 'der', Flughafen: 'der', Haltestelle: 'die', Ticket: 'das',
  Reise: 'die', Urlaub: 'der', Koffer: 'der', Pass: 'der', Sprache: 'die',
  Wort: 'das', Satz: 'der', Frage: 'die', Antwort: 'die', Name: 'der',
  Familie: 'die', Mutter: 'die', Vater: 'der', Bruder: 'der', Schwester: 'die',
  Sohn: 'der', Tochter: 'die', Eltern: 'die', Großvater: 'der', Großmutter: 'die',
  Onkel: 'der', Tante: 'die', Baby: 'das', Mädchen: 'das', Junge: 'der',
  Mensch: 'der', Leute: 'die', Gruppe: 'die', Partei: 'die', Regierung: 'die',
  Gesetz: 'das', Problem: 'das', Lösung: 'die', Idee: 'die', Plan: 'der',
  Ziel: 'das', Erfolg: 'der', Fehler: 'der', Hilfe: 'die', Beispiel: 'das',
  Grund: 'der', Teil: 'der', Anfang: 'der', Ende: 'das', Seite: 'die',
  Stück: 'das', Essen: 'das', Frühstück: 'das', Mittagessen: 'das',
  Abendessen: 'das', Suppe: 'die', Salat: 'der', Fleisch: 'das', Fisch: 'der',
  Gemüse: 'das', Obst: 'das', Kuchen: 'der', Zucker: 'der', Salz: 'das',
  Butter: 'die', Käse: 'der', Ei: 'das', Reis: 'der', Nudel: 'die',
  Kartoffel: 'die', Tomate: 'die', Gurke: 'die', Zwiebel: 'die',
  Gesundheit: 'die', Krankheit: 'die', Kopf: 'der', Auge: 'das', Ohr: 'das',
  Nase: 'die', Mund: 'der', Hand: 'die', Fuß: 'der', Herz: 'das',
  Rücken: 'der', Haar: 'das', Zahn: 'der', Finger: 'der', Arm: 'der',
  Bein: 'das', Körper: 'der', Sport: 'der', Spiel: 'das', Ball: 'der',
  Wetter: 'das', Regen: 'der', Schnee: 'der', Wind: 'der', Wolke: 'die',
  Fest: 'das', Geburtstag: 'der', Geschenk: 'das', Feier: 'die',
  Weihnachten: 'das', Ostern: 'das', Silvester: 'das',
  Kultur: 'die', Geschichte: 'die', Kunst: 'die', Wissenschaft: 'die',
  Universität: 'die', Student: 'der', Prüfung: 'die', Note: 'die',
  Nummer: 'die', Adresse: 'die', Polizei: 'die', Feuerwehr: 'die',
  Krankenhaus: 'das', Apotheke: 'die', Bank: 'die', Post: 'die',
  Bibliothek: 'die', Schwimmbad: 'das', Spielplatz: 'der', Rathaus: 'das',
};

// Common German verbs with present tense conjugations (ich/du/er forms)
const VERB_CONJUGATIONS = {
  sein: ['bin', 'bist', 'ist'],
  haben: ['habe', 'hast', 'hat'],
  machen: ['mache', 'machst', 'macht'],
  gehen: ['gehe', 'gehst', 'geht'],
  kommen: ['komme', 'kommst', 'kommt'],
  sagen: ['sage', 'sagst', 'sagt'],
  können: ['kann', 'kannst', 'kann'],
  müssen: ['muss', 'musst', 'muss'],
  wollen: ['will', 'willst', 'will'],
  sollen: ['soll', 'sollst', 'soll'],
  geben: ['gebe', 'gibst', 'gibt'],
  nehmen: ['nehme', 'nimmst', 'nimmt'],
  finden: ['finde', 'findest', 'findet'],
  stehen: ['stehe', 'stehst', 'steht'],
  liegen: ['liege', 'liegst', 'liegt'],
  spielen: ['spiele', 'spielst', 'spielt'],
  fahren: ['fahre', 'fährst', 'fährt'],
  lesen: ['lese', 'liest', 'liest'],
  essen: ['esse', 'isst', 'isst'],
  trinken: ['trinke', 'trinkst', 'trinkt'],
  schlafen: ['schlafe', 'schläfst', 'schläft'],
  sprechen: ['spreche', 'sprichst', 'spricht'],
  arbeiten: ['arbeite', 'arbeitest', 'arbeitet'],
  lernen: ['lerne', 'lernst', 'lernt'],
  kaufen: ['kaufe', 'kaufst', 'kauft'],
  öffnen: ['öffne', 'öffnest', 'öffnet'],
  schließen: ['schließe', 'schließt', 'schließt'],
  helfen: ['helfe', 'hilfst', 'hilft'],
  bringen: ['bringe', 'bringst', 'bringt'],
  denken: ['denke', 'denkst', 'denkt'],
  wissen: ['weiß', 'weißt', 'weiß'],
  leben: ['lebe', 'lebst', 'lebt'],
  lieben: ['liebe', 'liebst', 'liebt'],
  zeigen: ['zeige', 'zeigst', 'zeigt'],
  führen: ['führe', 'führst', 'führt'],
  bleiben: ['bleibe', 'bleibst', 'bleibt'],
  laufen: ['laufe', 'läufst', 'läuft'],
  tragen: ['trage', 'trägst', 'trägt'],
  singen: ['singe', 'singst', 'singt'],
  tanzen: ['tanze', 'tanzt', 'tanzt'],
  kochen: ['koche', 'kochst', 'kocht'],
  feiern: ['feiere', 'feierst', 'feiert'],
  besuchen: ['besuche', 'besuchst', 'besucht'],
  beginnen: ['beginne', 'beginnst', 'beginnt'],
  verstehen: ['verstehe', 'verstehst', 'versteht'],
};

// All conjugated forms mapped back to infinitive
const CONJ_TO_INF = {};
for (const [inf, forms] of Object.entries(VERB_CONJUGATIONS)) {
  for (const f of forms) CONJ_TO_INF[f] = inf;
  // Also map 3rd person plural (stem+en = infinitive for regular)
  CONJ_TO_INF[inf] = inf;
}

const seen = new Set();
const drills = [];

function addDrill(drill) {
  const key = drill.prompt;
  if (seen.has(key)) return;
  seen.add(key);
  drills.push(drill);
}

function shuffle(arr) {
  // Deterministic shuffle using string hash
  const sorted = [...arr].sort((a, b) => a.localeCompare(b));
  // Simple rotate based on length
  const rot = arr.length % 3;
  return [...sorted.slice(rot), ...sorted.slice(0, rot)];
}

// Process all content files
const files = fs.readdirSync(contentDir).filter(f => f.endsWith('.json'));
let contentCount = 0;

for (const file of files) {
  const data = JSON.parse(fs.readFileSync(path.join(contentDir, file), 'utf8'));
  if (!data.segments) continue;
  contentCount++;
  const contentId = data.contentItem?.id || file.replace('.json', '');

  for (const seg of data.segments) {
    const text = seg.germanText;
    if (!text) continue;
    const words = text.replace(/[.,!?;:"""]/g, '').split(/\s+/);

    // 1. Article exercises: find nouns (capitalized, not sentence-start)
    for (let i = 1; i < words.length; i++) {
      const w = words[i];
      if (w[0] && w[0] === w[0].toUpperCase() && w[0] !== w[0].toLowerCase()) {
        const clean = w.replace(/[^a-zA-ZäöüÄÖÜß]/g, '');
        if (NOUN_GENDERS[clean]) {
          const correct = NOUN_GENDERS[clean];
          const options = ['der', 'die', 'das'];
          addDrill({
            type: 'article',
            prompt: `___ ${clean}`,
            options,
            correct,
            context: text,
            contentId,
            level: 'A1',
          });
        }
      }
    }

    // 2. Fill-blank: find a conjugated verb, remove it, offer options
    for (const w of words) {
      const clean = w.toLowerCase().replace(/[^a-zA-ZäöüÄÖÜß]/g, '');
      if (CONJ_TO_INF[clean]) {
        const inf = CONJ_TO_INF[clean];
        const allForms = VERB_CONJUGATIONS[inf];
        if (!allForms) continue;
        const blank = text.replace(new RegExp(`\\b${w}\\b`), '___');
        if (blank === text) continue;
        // Pick 3 distinct options including correct
        const optionSet = new Set([clean, ...allForms]);
        const options = [...optionSet].slice(0, 3);
        if (options.length < 3) options.push(inf);
        addDrill({
          type: 'fill-blank',
          prompt: blank,
          options: shuffle(options.slice(0, 3)),
          correct: clean,
          verb: inf,
          contentId,
          level: 'A1',
        });
        break; // one per sentence
      }
    }

    // 3. Word order: short sentences (4-6 words)
    const cleanWords = text.replace(/[.!?]$/, '').split(/\s+/);
    if (cleanWords.length >= 4 && cleanWords.length <= 6) {
      const scrambled = [...cleanWords].sort((a, b) => {
        // Deterministic scramble: sort by reversed string
        return a.split('').reverse().join('').localeCompare(b.split('').reverse().join(''));
      });
      // Only add if scrambled != original
      if (scrambled.join(' ') !== cleanWords.join(' ')) {
        addDrill({
          type: 'word-order',
          prompt: scrambled.join(' / '),
          correct: cleanWords.join(' '),
          contentId,
          level: 'A1',
        });
      }
    }
  }
}

// Write output
fs.mkdirSync(path.dirname(outFile), { recursive: true });
const output = { generatedAt: new Date().toISOString(), drillCount: drills.length, sourceContentItems: contentCount, drills };
fs.writeFileSync(outFile, JSON.stringify(output, null, 2));

console.log(`✅ ${drills.length} grammar drills generated from ${contentCount} content items`);
console.log(`   - article: ${drills.filter(d => d.type === 'article').length}`);
console.log(`   - fill-blank: ${drills.filter(d => d.type === 'fill-blank').length}`);
console.log(`   - word-order: ${drills.filter(d => d.type === 'word-order').length}`);
console.log(`   Output: ${outFile}`);
