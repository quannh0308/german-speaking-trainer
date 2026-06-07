const fs = require('fs');
const path = require('path');

// Simple German->English title translations for common words
const translations = {
  // Common nouns/topics
  'Deutschlands': "Germany's", 'Feste': 'Festivals', 'Kultur': 'Culture', 'Essen': 'Food',
  'Reisen': 'Travel', 'Musik': 'Music', 'Sport': 'Sports', 'Natur': 'Nature',
  'Geschichte': 'History', 'Wissenschaft': 'Science', 'Technik': 'Technology',
  'Alltag': 'Everyday Life', 'Familie': 'Family', 'Arbeit': 'Work', 'Schule': 'School',
  'Gesundheit': 'Health', 'Wetter': 'Weather', 'Tiere': 'Animals', 'Stadt': 'City',
  'Land': 'Country', 'Meer': 'Sea', 'Berg': 'Mountain', 'Wald': 'Forest',
  'Garten': 'Garden', 'Haus': 'House', 'Auto': 'Car', 'Zug': 'Train',
  'Flugzeug': 'Airplane', 'Markt': 'Market', 'Laden': 'Shop', 'Kino': 'Cinema',
  'Theater': 'Theater', 'Museum': 'Museum', 'Park': 'Park', 'Straße': 'Street',
  'Brücke': 'Bridge', 'Kirche': 'Church', 'Schloss': 'Castle', 'Rathaus': 'Town Hall',
  'Bibliothek': 'Library', 'Universität': 'University', 'Krankenhaus': 'Hospital',
  'Bahnhof': 'Train Station', 'Flughafen': 'Airport', 'Hafen': 'Harbor',
  'Frühstück': 'Breakfast', 'Mittagessen': 'Lunch', 'Abendessen': 'Dinner',
  'Kuchen': 'Cake', 'Brot': 'Bread', 'Käse': 'Cheese', 'Wurst': 'Sausage',
  'Bier': 'Beer', 'Wein': 'Wine', 'Kaffee': 'Coffee', 'Tee': 'Tea',
  'Weihnachten': 'Christmas', 'Ostern': 'Easter', 'Silvester': 'New Year',
  'Geburtstag': 'Birthday', 'Hochzeit': 'Wedding', 'Urlaub': 'Vacation',
  'Morgen': 'Morning', 'Abend': 'Evening', 'Nacht': 'Night', 'Tag': 'Day',
  'Woche': 'Week', 'Monat': 'Month', 'Jahr': 'Year', 'Zeit': 'Time',
  'Freunde': 'Friends', 'Liebe': 'Love', 'Glück': 'Happiness', 'Traum': 'Dream',
  'Hoffnung': 'Hope', 'Angst': 'Fear', 'Freude': 'Joy', 'Trauer': 'Sadness',
  'Mut': 'Courage', 'Kraft': 'Strength', 'Ruhe': 'Peace', 'Stille': 'Silence',
  'Licht': 'Light', 'Dunkelheit': 'Darkness', 'Sonne': 'Sun', 'Mond': 'Moon',
  'Sterne': 'Stars', 'Regen': 'Rain', 'Schnee': 'Snow', 'Wind': 'Wind',
  'Feuer': 'Fire', 'Wasser': 'Water', 'Erde': 'Earth', 'Luft': 'Air',
  'Philosophie': 'Philosophy', 'Politik': 'Politics', 'Wirtschaft': 'Economy',
  'Gesellschaft': 'Society', 'Demokratie': 'Democracy', 'Freiheit': 'Freedom',
  'Gerechtigkeit': 'Justice', 'Wahrheit': 'Truth', 'Zukunft': 'Future',
  'Vergangenheit': 'Past', 'Gegenwart': 'Present', 'Veränderung': 'Change',
  'Erfolg': 'Success', 'Scheitern': 'Failure', 'Anfang': 'Beginning', 'Ende': 'End',
  'Weg': 'Path', 'Ziel': 'Goal', 'Reise': 'Journey', 'Abenteuer': 'Adventure',
  'Humor': 'Humor', 'Witz': 'Joke', 'Lachen': 'Laughter', 'Spaß': 'Fun',
  'Nachrichten': 'News', 'Zeitung': 'Newspaper', 'Radio': 'Radio',
  'Fernseher': 'Television', 'Internet': 'Internet', 'Handy': 'Phone',
  'Computer': 'Computer', 'Bildschirm': 'Screen', 'Tastatur': 'Keyboard',
  'Meldungen': 'Reports', 'Kulturmeldungen': 'Culture News',
  'Perspektiven': 'Perspectives', 'Gedanken': 'Thoughts', 'Ideen': 'Ideas',
  'Fragen': 'Questions', 'Antworten': 'Answers', 'Probleme': 'Problems',
  'Lösungen': 'Solutions', 'Möglichkeiten': 'Possibilities',
  'Herausforderungen': 'Challenges', 'Erfahrungen': 'Experiences',
  'Erinnerungen': 'Memories', 'Geschichten': 'Stories', 'Märchen': 'Fairy Tales',
  'Witze': 'Jokes', 'Satire': 'Satire', 'Ironie': 'Irony',
  'Romantik': 'Romance', 'Drama': 'Drama', 'Komödie': 'Comedy', 'Tragödie': 'Tragedy',
  'Berlin': 'Berlin', 'München': 'Munich', 'Hamburg': 'Hamburg', 'Köln': 'Cologne',
  'Frankfurt': 'Frankfurt', 'Wien': 'Vienna', 'Zürich': 'Zurich',
  'Deutschland': 'Germany', 'Österreich': 'Austria', 'Schweiz': 'Switzerland',
  'Europa': 'Europe', 'Welt': 'World',
  'Der': 'The', 'Die': 'The', 'Das': 'The', 'Ein': 'A', 'Eine': 'A',
  'und': 'and', 'oder': 'or', 'aber': 'but', 'mit': 'with', 'ohne': 'without',
  'für': 'for', 'von': 'from', 'zu': 'to', 'in': 'in', 'an': 'at', 'auf': 'on',
  'im': 'in the', 'am': 'at the', 'zum': 'to the', 'zur': 'to the',
  'des': 'of the', 'dem': 'the', 'den': 'the', 'der': 'the', 'die': 'the', 'das': 'the',
  'ist': 'is', 'sind': 'are', 'war': 'was', 'hat': 'has', 'wird': 'will',
  'kann': 'can', 'muss': 'must', 'soll': 'should', 'will': 'wants',
  'über': 'about', 'unter': 'under', 'zwischen': 'between', 'durch': 'through',
  'nach': 'after', 'vor': 'before', 'seit': 'since', 'bis': 'until',
  'Leben': 'Life', 'Tod': 'Death', 'Geburt': 'Birth', 'Kindheit': 'Childhood',
  'Jugend': 'Youth', 'Alter': 'Age', 'Mensch': 'Human', 'Menschen': 'People',
  'Kinder': 'Children', 'Eltern': 'Parents', 'Mutter': 'Mother', 'Vater': 'Father',
  'Bruder': 'Brother', 'Schwester': 'Sister', 'Sohn': 'Son', 'Tochter': 'Daughter',
  'Neue': 'New', 'Alte': 'Old', 'Große': 'Big', 'Kleine': 'Small',
  'Gute': 'Good', 'Schlechte': 'Bad', 'Schöne': 'Beautiful', 'Hässliche': 'Ugly',
  'Schnelle': 'Fast', 'Langsame': 'Slow', 'Starke': 'Strong', 'Schwache': 'Weak',
  'neue': 'new', 'alte': 'old', 'große': 'big', 'kleine': 'small',
  'gute': 'good', 'schlechte': 'bad', 'schöne': 'beautiful',
  'Warum': 'Why', 'Wie': 'How', 'Was': 'What', 'Wo': 'Where', 'Wer': 'Who',
  'Wann': 'When', 'Welche': 'Which',
};

// Fallback: use first segment's englishTranslation
function translateTitle(title, segments) {
  // Try word-by-word translation
  const words = title.split(/\s+/);
  const translated = words.map(w => {
    const clean = w.replace(/[.,!?:;'"()-]/g, '');
    return translations[clean] || translations[clean.toLowerCase()] || null;
  });
  
  if (translated.every(t => t !== null)) {
    return translated.join(' ');
  }
  
  // If we can translate most words (>60%), use that
  const known = translated.filter(t => t !== null).length;
  if (known / words.length > 0.6) {
    return words.map((w, i) => translated[i] || w).join(' ');
  }
  
  // Fallback: use first segment's English translation (truncated to title-like length)
  if (segments && segments.length > 0 && segments[0].englishTranslation) {
    const eng = segments[0].englishTranslation;
    // Truncate at ~60 chars on word boundary
    if (eng.length > 60) {
      return eng.substring(0, 57).replace(/\s+\S*$/, '') + '...';
    }
    return eng;
  }
  
  return title; // worst case: keep German
}

const dir = path.join(__dirname, '..', 'data', 'content');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));

let added = 0, skipped = 0;
for (const file of files) {
  const filePath = path.join(dir, file);
  const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  
  if (data.contentItem.englishTitle) { skipped++; continue; }
  
  const englishTitle = translateTitle(data.contentItem.title, data.segments);
  data.contentItem.englishTitle = englishTitle;
  
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n');
  added++;
}

console.log(`Done: ${added} titles added, ${skipped} already had one. Total: ${files.length}`);
