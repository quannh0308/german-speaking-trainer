const fs = require('fs');
const path = require('path');

// Hardcoded dictionary of top German words
const dictionary = {
  // Top 50 verbs
  'sein': { english: 'to be', partOfSpeech: 'verb' },
  'haben': { english: 'to have', partOfSpeech: 'verb' },
  'werden': { english: 'to become', partOfSpeech: 'verb' },
  'können': { english: 'to be able to', partOfSpeech: 'verb' },
  'müssen': { english: 'to must', partOfSpeech: 'verb' },
  'sollen': { english: 'to should', partOfSpeech: 'verb' },
  'wollen': { english: 'to want', partOfSpeech: 'verb' },
  'dürfen': { english: 'to be allowed to', partOfSpeech: 'verb' },
  'machen': { english: 'to make/do', partOfSpeech: 'verb' },
  'gehen': { english: 'to go', partOfSpeech: 'verb' },
  'kommen': { english: 'to come', partOfSpeech: 'verb' },
  'sehen': { english: 'to see', partOfSpeech: 'verb' },
  'geben': { english: 'to give', partOfSpeech: 'verb' },
  'nehmen': { english: 'to take', partOfSpeech: 'verb' },
  'finden': { english: 'to find', partOfSpeech: 'verb' },
  'denken': { english: 'to think', partOfSpeech: 'verb' },
  'sagen': { english: 'to say', partOfSpeech: 'verb' },
  'wissen': { english: 'to know (fact)', partOfSpeech: 'verb' },
  'lassen': { english: 'to let/leave', partOfSpeech: 'verb' },
  'stehen': { english: 'to stand', partOfSpeech: 'verb' },
  'liegen': { english: 'to lie/be located', partOfSpeech: 'verb' },
  'bringen': { english: 'to bring', partOfSpeech: 'verb' },
  'sprechen': { english: 'to speak', partOfSpeech: 'verb' },
  'halten': { english: 'to hold/stop', partOfSpeech: 'verb' },
  'führen': { english: 'to lead', partOfSpeech: 'verb' },
  'legen': { english: 'to lay/put', partOfSpeech: 'verb' },
  'setzen': { english: 'to set/place', partOfSpeech: 'verb' },
  'fahren': { english: 'to drive/travel', partOfSpeech: 'verb' },
  'schreiben': { english: 'to write', partOfSpeech: 'verb' },
  'lesen': { english: 'to read', partOfSpeech: 'verb' },
  'spielen': { english: 'to play', partOfSpeech: 'verb' },
  'tragen': { english: 'to carry/wear', partOfSpeech: 'verb' },
  'laufen': { english: 'to run/walk', partOfSpeech: 'verb' },
  'schlafen': { english: 'to sleep', partOfSpeech: 'verb' },
  'rufen': { english: 'to call/shout', partOfSpeech: 'verb' },
  'bleiben': { english: 'to stay/remain', partOfSpeech: 'verb' },
  'bitten': { english: 'to ask/request', partOfSpeech: 'verb' },
  'arbeiten': { english: 'to work', partOfSpeech: 'verb' },
  'heißen': { english: 'to be called', partOfSpeech: 'verb' },
  'lernen': { english: 'to learn', partOfSpeech: 'verb' },
  'leben': { english: 'to live', partOfSpeech: 'verb' },
  'brauchen': { english: 'to need', partOfSpeech: 'verb' },
  'folgen': { english: 'to follow', partOfSpeech: 'verb' },
  'glauben': { english: 'to believe', partOfSpeech: 'verb' },
  'helfen': { english: 'to help', partOfSpeech: 'verb' },
  'zeigen': { english: 'to show', partOfSpeech: 'verb' },
  'kaufen': { english: 'to buy', partOfSpeech: 'verb' },
  'kennen': { english: 'to know (person)', partOfSpeech: 'verb' },
  'mögen': { english: 'to like', partOfSpeech: 'verb' },
  'öffnen': { english: 'to open', partOfSpeech: 'verb' },
  'verstehen': { english: 'to understand', partOfSpeech: 'verb' },
  'versuchen': { english: 'to try', partOfSpeech: 'verb' },
  'beginnen': { english: 'to begin', partOfSpeech: 'verb' },
  'essen': { english: 'to eat', partOfSpeech: 'verb' },
  'trinken': { english: 'to drink', partOfSpeech: 'verb' },
  'vergessen': { english: 'to forget', partOfSpeech: 'verb' },
  'schließen': { english: 'to close', partOfSpeech: 'verb' },
  'warten': { english: 'to wait', partOfSpeech: 'verb' },
  'erklären': { english: 'to explain', partOfSpeech: 'verb' },
  'fragen': { english: 'to ask', partOfSpeech: 'verb' },
  'antworten': { english: 'to answer', partOfSpeech: 'verb' },
  'suchen': { english: 'to search', partOfSpeech: 'verb' },
  'bekommen': { english: 'to receive', partOfSpeech: 'verb' },
  'ziehen': { english: 'to pull/move', partOfSpeech: 'verb' },
  'fallen': { english: 'to fall', partOfSpeech: 'verb' },
  'verlieren': { english: 'to lose', partOfSpeech: 'verb' },
  'gewinnen': { english: 'to win', partOfSpeech: 'verb' },
  'bauen': { english: 'to build', partOfSpeech: 'verb' },
  'ändern': { english: 'to change', partOfSpeech: 'verb' },
  'fühlen': { english: 'to feel', partOfSpeech: 'verb' },
  'erreichen': { english: 'to reach/achieve', partOfSpeech: 'verb' },

  // Top 100 nouns with articles
  'der Mann': { english: 'the man', partOfSpeech: 'noun' },
  'die Frau': { english: 'the woman', partOfSpeech: 'noun' },
  'das Kind': { english: 'the child', partOfSpeech: 'noun' },
  'der Tag': { english: 'the day', partOfSpeech: 'noun' },
  'die Zeit': { english: 'the time', partOfSpeech: 'noun' },
  'das Jahr': { english: 'the year', partOfSpeech: 'noun' },
  'der Weg': { english: 'the way/path', partOfSpeech: 'noun' },
  'die Welt': { english: 'the world', partOfSpeech: 'noun' },
  'das Haus': { english: 'the house', partOfSpeech: 'noun' },
  'der Mensch': { english: 'the human/person', partOfSpeech: 'noun' },
  'die Stadt': { english: 'the city', partOfSpeech: 'noun' },
  'das Land': { english: 'the country/land', partOfSpeech: 'noun' },
  'der Freund': { english: 'the friend', partOfSpeech: 'noun' },
  'die Arbeit': { english: 'the work', partOfSpeech: 'noun' },
  'das Wasser': { english: 'the water', partOfSpeech: 'noun' },
  'der Abend': { english: 'the evening', partOfSpeech: 'noun' },
  'die Nacht': { english: 'the night', partOfSpeech: 'noun' },
  'das Geld': { english: 'the money', partOfSpeech: 'noun' },
  'der Morgen': { english: 'the morning', partOfSpeech: 'noun' },
  'die Schule': { english: 'the school', partOfSpeech: 'noun' },
  'das Buch': { english: 'the book', partOfSpeech: 'noun' },
  'der Kopf': { english: 'the head', partOfSpeech: 'noun' },
  'die Hand': { english: 'the hand', partOfSpeech: 'noun' },
  'das Auge': { english: 'the eye', partOfSpeech: 'noun' },
  'der Platz': { english: 'the place/square', partOfSpeech: 'noun' },
  'die Straße': { english: 'the street', partOfSpeech: 'noun' },
  'das Wort': { english: 'the word', partOfSpeech: 'noun' },
  'der Teil': { english: 'the part', partOfSpeech: 'noun' },
  'die Frage': { english: 'the question', partOfSpeech: 'noun' },
  'das Problem': { english: 'the problem', partOfSpeech: 'noun' },
  'der Vater': { english: 'the father', partOfSpeech: 'noun' },
  'die Mutter': { english: 'the mother', partOfSpeech: 'noun' },
  'das Mädchen': { english: 'the girl', partOfSpeech: 'noun' },
  'der Bruder': { english: 'the brother', partOfSpeech: 'noun' },
  'die Schwester': { english: 'the sister', partOfSpeech: 'noun' },
  'das Essen': { english: 'the food/meal', partOfSpeech: 'noun' },
  'der Arzt': { english: 'the doctor', partOfSpeech: 'noun' },
  'die Tür': { english: 'the door', partOfSpeech: 'noun' },
  'das Auto': { english: 'the car', partOfSpeech: 'noun' },
  'der Tisch': { english: 'the table', partOfSpeech: 'noun' },
  'die Musik': { english: 'the music', partOfSpeech: 'noun' },
  'das Fenster': { english: 'the window', partOfSpeech: 'noun' },
  'der Hund': { english: 'the dog', partOfSpeech: 'noun' },
  'die Katze': { english: 'the cat', partOfSpeech: 'noun' },
  'das Bett': { english: 'the bed', partOfSpeech: 'noun' },
  'der Stuhl': { english: 'the chair', partOfSpeech: 'noun' },
  'die Küche': { english: 'the kitchen', partOfSpeech: 'noun' },
  'das Zimmer': { english: 'the room', partOfSpeech: 'noun' },
  'der Garten': { english: 'the garden', partOfSpeech: 'noun' },
  'die Familie': { english: 'the family', partOfSpeech: 'noun' },
  'das Telefon': { english: 'the telephone', partOfSpeech: 'noun' },
  'der Baum': { english: 'the tree', partOfSpeech: 'noun' },
  'die Blume': { english: 'the flower', partOfSpeech: 'noun' },
  'das Herz': { english: 'the heart', partOfSpeech: 'noun' },
  'der Berg': { english: 'the mountain', partOfSpeech: 'noun' },
  'die Sonne': { english: 'the sun', partOfSpeech: 'noun' },
  'das Meer': { english: 'the sea', partOfSpeech: 'noun' },
  'der Himmel': { english: 'the sky/heaven', partOfSpeech: 'noun' },
  'die Luft': { english: 'the air', partOfSpeech: 'noun' },
  'das Feuer': { english: 'the fire', partOfSpeech: 'noun' },
  'der Regen': { english: 'the rain', partOfSpeech: 'noun' },
  'die Erde': { english: 'the earth', partOfSpeech: 'noun' },
  'das Tier': { english: 'the animal', partOfSpeech: 'noun' },
  'der Zug': { english: 'the train', partOfSpeech: 'noun' },
  'die Reise': { english: 'the journey', partOfSpeech: 'noun' },
  'das Spiel': { english: 'the game', partOfSpeech: 'noun' },
  'der Film': { english: 'the film/movie', partOfSpeech: 'noun' },
  'die Geschichte': { english: 'the story/history', partOfSpeech: 'noun' },
  'das Ende': { english: 'the end', partOfSpeech: 'noun' },
  'der Anfang': { english: 'the beginning', partOfSpeech: 'noun' },
  'die Liebe': { english: 'the love', partOfSpeech: 'noun' },
  'das Leben': { english: 'the life', partOfSpeech: 'noun' },
  'der Tod': { english: 'the death', partOfSpeech: 'noun' },
  'die Sprache': { english: 'the language', partOfSpeech: 'noun' },
  'das Beispiel': { english: 'the example', partOfSpeech: 'noun' },
  'der Sohn': { english: 'the son', partOfSpeech: 'noun' },
  'die Tochter': { english: 'the daughter', partOfSpeech: 'noun' },
  'das Haar': { english: 'the hair', partOfSpeech: 'noun' },
  'der Fuß': { english: 'the foot', partOfSpeech: 'noun' },
  'die Seite': { english: 'the side/page', partOfSpeech: 'noun' },
  'das Gesicht': { english: 'the face', partOfSpeech: 'noun' },
  'der Name': { english: 'the name', partOfSpeech: 'noun' },
  'die Antwort': { english: 'the answer', partOfSpeech: 'noun' },
  'das Stück': { english: 'the piece', partOfSpeech: 'noun' },
  'der Lehrer': { english: 'the teacher', partOfSpeech: 'noun' },
  'die Klasse': { english: 'the class', partOfSpeech: 'noun' },
  'das Bild': { english: 'the picture', partOfSpeech: 'noun' },
  'der Brief': { english: 'the letter', partOfSpeech: 'noun' },
  'die Zeitung': { english: 'the newspaper', partOfSpeech: 'noun' },
  'das Geschenk': { english: 'the gift', partOfSpeech: 'noun' },
  'der Schlüssel': { english: 'the key', partOfSpeech: 'noun' },
  'die Uhr': { english: 'the clock/watch', partOfSpeech: 'noun' },
  'das Licht': { english: 'the light', partOfSpeech: 'noun' },
  'der Markt': { english: 'the market', partOfSpeech: 'noun' },
  'die Kirche': { english: 'the church', partOfSpeech: 'noun' },
  'das Restaurant': { english: 'the restaurant', partOfSpeech: 'noun' },
  'der Bahnhof': { english: 'the train station', partOfSpeech: 'noun' },
  'die Brücke': { english: 'the bridge', partOfSpeech: 'noun' },
  'das Krankenhaus': { english: 'the hospital', partOfSpeech: 'noun' },
  'der Flughafen': { english: 'the airport', partOfSpeech: 'noun' },

  // Top 50 adjectives
  'gut': { english: 'good', partOfSpeech: 'adjective' },
  'neu': { english: 'new', partOfSpeech: 'adjective' },
  'groß': { english: 'big/tall', partOfSpeech: 'adjective' },
  'klein': { english: 'small', partOfSpeech: 'adjective' },
  'alt': { english: 'old', partOfSpeech: 'adjective' },
  'jung': { english: 'young', partOfSpeech: 'adjective' },
  'lang': { english: 'long', partOfSpeech: 'adjective' },
  'kurz': { english: 'short', partOfSpeech: 'adjective' },
  'schön': { english: 'beautiful', partOfSpeech: 'adjective' },
  'schnell': { english: 'fast', partOfSpeech: 'adjective' },
  'langsam': { english: 'slow', partOfSpeech: 'adjective' },
  'stark': { english: 'strong', partOfSpeech: 'adjective' },
  'schwach': { english: 'weak', partOfSpeech: 'adjective' },
  'wichtig': { english: 'important', partOfSpeech: 'adjective' },
  'richtig': { english: 'correct/right', partOfSpeech: 'adjective' },
  'falsch': { english: 'wrong/false', partOfSpeech: 'adjective' },
  'kalt': { english: 'cold', partOfSpeech: 'adjective' },
  'warm': { english: 'warm', partOfSpeech: 'adjective' },
  'heiß': { english: 'hot', partOfSpeech: 'adjective' },
  'dunkel': { english: 'dark', partOfSpeech: 'adjective' },
  'hell': { english: 'bright/light', partOfSpeech: 'adjective' },
  'laut': { english: 'loud', partOfSpeech: 'adjective' },
  'leise': { english: 'quiet', partOfSpeech: 'adjective' },
  'schwer': { english: 'heavy/difficult', partOfSpeech: 'adjective' },
  'leicht': { english: 'light/easy', partOfSpeech: 'adjective' },
  'voll': { english: 'full', partOfSpeech: 'adjective' },
  'leer': { english: 'empty', partOfSpeech: 'adjective' },
  'offen': { english: 'open', partOfSpeech: 'adjective' },
  'frei': { english: 'free', partOfSpeech: 'adjective' },
  'billig': { english: 'cheap', partOfSpeech: 'adjective' },
  'teuer': { english: 'expensive', partOfSpeech: 'adjective' },
  'früh': { english: 'early', partOfSpeech: 'adjective' },
  'spät': { english: 'late', partOfSpeech: 'adjective' },
  'nah': { english: 'near/close', partOfSpeech: 'adjective' },
  'weit': { english: 'far/wide', partOfSpeech: 'adjective' },
  'müde': { english: 'tired', partOfSpeech: 'adjective' },
  'krank': { english: 'sick', partOfSpeech: 'adjective' },
  'gesund': { english: 'healthy', partOfSpeech: 'adjective' },
  'glücklich': { english: 'happy', partOfSpeech: 'adjective' },
  'traurig': { english: 'sad', partOfSpeech: 'adjective' },
  'böse': { english: 'angry/evil', partOfSpeech: 'adjective' },
  'nett': { english: 'nice/kind', partOfSpeech: 'adjective' },
  'schlecht': { english: 'bad', partOfSpeech: 'adjective' },
  'möglich': { english: 'possible', partOfSpeech: 'adjective' },
  'einfach': { english: 'simple/easy', partOfSpeech: 'adjective' },
  'schwierig': { english: 'difficult', partOfSpeech: 'adjective' },
  'sicher': { english: 'safe/certain', partOfSpeech: 'adjective' },
  'gefährlich': { english: 'dangerous', partOfSpeech: 'adjective' },
  'fertig': { english: 'ready/finished', partOfSpeech: 'adjective' },
  'interessant': { english: 'interesting', partOfSpeech: 'adjective' },

  // Top 30 prepositions/conjunctions/adverbs
  'und': { english: 'and', partOfSpeech: 'conjunction' },
  'oder': { english: 'or', partOfSpeech: 'conjunction' },
  'aber': { english: 'but', partOfSpeech: 'conjunction' },
  'weil': { english: 'because', partOfSpeech: 'conjunction' },
  'wenn': { english: 'if/when', partOfSpeech: 'conjunction' },
  'dass': { english: 'that', partOfSpeech: 'conjunction' },
  'obwohl': { english: 'although', partOfSpeech: 'conjunction' },
  'während': { english: 'while/during', partOfSpeech: 'conjunction' },
  'bevor': { english: 'before', partOfSpeech: 'conjunction' },
  'nachdem': { english: 'after', partOfSpeech: 'conjunction' },
  'in': { english: 'in/into', partOfSpeech: 'preposition' },
  'auf': { english: 'on/onto', partOfSpeech: 'preposition' },
  'an': { english: 'at/on', partOfSpeech: 'preposition' },
  'mit': { english: 'with', partOfSpeech: 'preposition' },
  'für': { english: 'for', partOfSpeech: 'preposition' },
  'von': { english: 'from/of', partOfSpeech: 'preposition' },
  'zu': { english: 'to', partOfSpeech: 'preposition' },
  'nach': { english: 'after/to', partOfSpeech: 'preposition' },
  'über': { english: 'over/about', partOfSpeech: 'preposition' },
  'unter': { english: 'under', partOfSpeech: 'preposition' },
  'zwischen': { english: 'between', partOfSpeech: 'preposition' },
  'neben': { english: 'next to', partOfSpeech: 'preposition' },
  'vor': { english: 'before/in front of', partOfSpeech: 'preposition' },
  'hinter': { english: 'behind', partOfSpeech: 'preposition' },
  'ohne': { english: 'without', partOfSpeech: 'preposition' },
  'gegen': { english: 'against', partOfSpeech: 'preposition' },
  'durch': { english: 'through', partOfSpeech: 'preposition' },
  'um': { english: 'around/at (time)', partOfSpeech: 'preposition' },
  'bis': { english: 'until/to', partOfSpeech: 'preposition' },
  'seit': { english: 'since/for (time)', partOfSpeech: 'preposition' },
  'hier': { english: 'here', partOfSpeech: 'adverb' },
  'dort': { english: 'there', partOfSpeech: 'adverb' },
  'heute': { english: 'today', partOfSpeech: 'adverb' },
  'morgen': { english: 'tomorrow', partOfSpeech: 'adverb' },
  'gestern': { english: 'yesterday', partOfSpeech: 'adverb' },
  'immer': { english: 'always', partOfSpeech: 'adverb' },
  'nie': { english: 'never', partOfSpeech: 'adverb' },
  'oft': { english: 'often', partOfSpeech: 'adverb' },
  'manchmal': { english: 'sometimes', partOfSpeech: 'adverb' },
  'vielleicht': { english: 'maybe/perhaps', partOfSpeech: 'adverb' },
  'schon': { english: 'already', partOfSpeech: 'adverb' },
  'noch': { english: 'still/yet', partOfSpeech: 'adverb' },
  'sehr': { english: 'very', partOfSpeech: 'adverb' },
  'auch': { english: 'also/too', partOfSpeech: 'adverb' },
  'nur': { english: 'only', partOfSpeech: 'adverb' },
  'jetzt': { english: 'now', partOfSpeech: 'adverb' },
  'dann': { english: 'then', partOfSpeech: 'adverb' },
  'wieder': { english: 'again', partOfSpeech: 'adverb' },
  'zusammen': { english: 'together', partOfSpeech: 'adverb' },
  'gern': { english: 'gladly/willingly', partOfSpeech: 'adverb' },

  // Additional common words
  'ich': { english: 'I', partOfSpeech: 'pronoun' },
  'du': { english: 'you (informal)', partOfSpeech: 'pronoun' },
  'er': { english: 'he', partOfSpeech: 'pronoun' },
  'sie': { english: 'she/they', partOfSpeech: 'pronoun' },
  'es': { english: 'it', partOfSpeech: 'pronoun' },
  'wir': { english: 'we', partOfSpeech: 'pronoun' },
  'ihr': { english: 'you (plural)', partOfSpeech: 'pronoun' },
  'nicht': { english: 'not', partOfSpeech: 'adverb' },
  'ja': { english: 'yes', partOfSpeech: 'adverb' },
  'nein': { english: 'no', partOfSpeech: 'adverb' },
  'bitte': { english: 'please', partOfSpeech: 'adverb' },
  'danke': { english: 'thank you', partOfSpeech: 'interjection' },
  'warum': { english: 'why', partOfSpeech: 'adverb' },
  'wie': { english: 'how', partOfSpeech: 'adverb' },
  'was': { english: 'what', partOfSpeech: 'pronoun' },
  'wer': { english: 'who', partOfSpeech: 'pronoun' },
  'wo': { english: 'where', partOfSpeech: 'adverb' },
  'wann': { english: 'when', partOfSpeech: 'adverb' },
};

// Build a lookup for bare nouns (without article)
const nounLookup = {};
Object.entries(dictionary).forEach(([key, val]) => {
  if (val.partOfSpeech === 'noun') {
    const bare = key.replace(/^(der|die|das)\s+/, '');
    nounLookup[bare.toLowerCase()] = { german: key, ...val };
  }
});

const contentDir = path.join(__dirname, '..', 'data', 'content');
const outputPath = path.join(__dirname, '..', 'data', 'vocabulary-seed.json');

// Extract words from content files
const vocabMap = new Map(); // german_lower -> { german, english, contentId, partOfSpeech }

const files = fs.readdirSync(contentDir).filter(f => f.endsWith('.json'));
console.log(`Reading ${files.length} content files...`);

for (const file of files) {
  const data = JSON.parse(fs.readFileSync(path.join(contentDir, file), 'utf8'));
  const contentId = data.id || file.replace('.json', '');

  // Collect words from segments and vocabulary
  const allWords = [];

  if (data.vocabulary && Array.isArray(data.vocabulary)) {
    for (const v of data.vocabulary) {
      if (v.german) allWords.push(v);
    }
  }

  if (data.segments && Array.isArray(data.segments)) {
    for (const seg of data.segments) {
      if (seg.words && Array.isArray(seg.words)) {
        for (const w of seg.words) {
          if (w.german || w.word) {
            allWords.push({ german: w.german || w.word, english: w.english || w.translation || '' });
          }
        }
      }
      // Also extract individual words from segment text
      if (seg.german || seg.text) {
        const text = seg.german || seg.text;
        const words = text.replace(/[.,!?;:"""()]/g, '').split(/\s+/);
        for (const w of words) {
          if (w.length > 1) allWords.push({ german: w, english: '' });
        }
      }
    }
  }

  // Process extracted words
  for (const w of allWords) {
    const german = w.german?.trim();
    if (!german || german.length < 2) continue;
    const key = german.toLowerCase();

    if (vocabMap.has(key) && vocabMap.get(key).english) continue; // Already have good translation

    let english = w.english?.trim() || '';
    let partOfSpeech = w.partOfSpeech || '';

    // Try dictionary lookup
    if (!english) {
      if (dictionary[german]) {
        english = dictionary[german].english;
        partOfSpeech = dictionary[german].partOfSpeech;
      } else if (dictionary[key]) {
        english = dictionary[key].english;
        partOfSpeech = dictionary[key].partOfSpeech;
      } else if (nounLookup[key]) {
        english = nounLookup[key].english;
        partOfSpeech = 'noun';
      }
    }

    if (english) {
      const entry = { german, english, contentId };
      if (partOfSpeech) entry.partOfSpeech = partOfSpeech;
      vocabMap.set(key, entry);
    }
  }
}

// Add dictionary words that weren't found in content (for completeness)
Object.entries(dictionary).forEach(([german, info]) => {
  const key = german.toLowerCase();
  if (!vocabMap.has(key)) {
    const entry = { german, english: info.english, contentId: 'dictionary' };
    if (info.partOfSpeech) entry.partOfSpeech = info.partOfSpeech;
    vocabMap.set(key, entry);
  }
});

const result = Array.from(vocabMap.values())
  .sort((a, b) => a.german.localeCompare(b.german, 'de'));

fs.writeFileSync(outputPath, JSON.stringify(result, null, 2));
console.log(`\nVocabulary seed generated: ${result.length} words`);
console.log(`  From content: ${result.filter(w => w.contentId !== 'dictionary').length}`);
console.log(`  From dictionary: ${result.filter(w => w.contentId === 'dictionary').length}`);
console.log(`Output: ${outputPath}`);
