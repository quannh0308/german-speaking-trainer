const CLEANUP_KEY = 'vocab_cleanup_v2';
const STORAGE_KEY = 'vocabulary_bank';

const STOP_WORDS = new Set(['der','die','das','ein','eine','einer','einem','einen','im','am','zum','zur','vom','beim','und','oder','aber','denn','weil','dass','wenn','als','ob','ich','du','er','sie','es','wir','ihr','mein','dein','sein','ist','sind','war','hat','haben','wird','werden','kann','muss','soll','will','nicht','auch','noch','schon','nur','sehr','hier','dort','da','so','wie','auf','in','an','von','mit','zu','fuer','aus','nach','bei','um','durch','den','dem','des']);

// Basic dictionary for enriching empty translations
const DICT: Record<string, string> = {
  Zug:'train',Hund:'dog',Katze:'cat',Haus:'house',Auto:'car',Buch:'book',Tisch:'table',Stuhl:'chair',
  Wasser:'water',Brot:'bread',Milch:'milk',Kaffee:'coffee',Tee:'tea',Bier:'beer',Wein:'wine',
  Mann:'man',Frau:'woman',Kind:'child',Freund:'friend',Lehrer:'teacher',Arzt:'doctor',
  Tag:'day',Nacht:'night',Morgen:'morning',Abend:'evening',Woche:'week',Monat:'month',Jahr:'year',
  Stadt:'city',Land:'country',Straße:'street',Schule:'school',Arbeit:'work',Geld:'money',Zeit:'time',
  groß:'big',klein:'small',gut:'good',schlecht:'bad',neu:'new',alt:'old',schnell:'fast',langsam:'slow',
  schön:'beautiful',heiß:'hot',kalt:'cold',lang:'long',kurz:'short',teuer:'expensive',billig:'cheap',
  gehen:'to go',kommen:'to come',machen:'to do',sehen:'to see',essen:'to eat',trinken:'to drink',
  sprechen:'to speak',lesen:'to read',schreiben:'to write',lernen:'to learn',spielen:'to play',
  kaufen:'to buy',brauchen:'to need',wohnen:'to live',arbeiten:'to work',fahren:'to drive',
  Frühstück:'breakfast',Mittagessen:'lunch',Abendessen:'dinner',Küche:'kitchen',Zimmer:'room',
  Bahnhof:'train station',Flughafen:'airport',Supermarkt:'supermarket',Krankenhaus:'hospital',
  Geburtstag:'birthday',Weihnachten:'christmas',Urlaub:'vacation',Reise:'journey',Musik:'music',
  heute:'today',morgen:'tomorrow',gestern:'yesterday',immer:'always',manchmal:'sometimes',nie:'never',
  bitte:'please',danke:'thanks',ja:'yes',nein:'no',vielleicht:'maybe',natürlich:'of course',
};

export function cleanupVocabulary() {
  if (localStorage.getItem(CLEANUP_KEY)) return;
  
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) { localStorage.setItem(CLEANUP_KEY, 'true'); return; }
  
  const words = JSON.parse(raw);
  const cleaned = words
    .filter((w: any) => !STOP_WORDS.has(w.german.toLowerCase()) && w.german.length > 2 && w.english?.toLowerCase().replace(/[.]/g,"") !== w.german.toLowerCase().replace(/[.]/g,""))
    .map((w: any) => {
      if (!w.english || w.english === '?' || w.english === '') {
        const match = DICT[w.german] || DICT[w.german.toLowerCase()];
        if (match) w.english = match;
      }
      return w;
    });
  
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
  localStorage.setItem(CLEANUP_KEY, 'true');
}
