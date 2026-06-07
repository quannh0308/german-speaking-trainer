/**
 * Generate 100 content items (v3) - 10 topics x 10 items.
 * Topics: healthcare, housing, workplace, shopping, transportation, education, relationships, hobbies, finance, emergencies
 * Run: node scripts/generate-100-v3.js
 */
const { randomUUID } = require('crypto');
const fs = require('fs');
const path = require('path');

const VOICES = ['Daniel', 'Vicki', 'Hannah'];
const TONES = ['instructional', 'conversational', 'formal', 'informal', 'humorous', 'dramatic', 'motivational', 'factual', 'storytelling', 'poetic'];
const DIFFICULTIES = ['beginner','beginner','beginner','beginner','intermediate','intermediate','intermediate','intermediate','advanced','advanced'];

// Simple word-level translations for common German words
const DICT = {
  'Ich':'I','ich':'I','Du':'You','du':'you','Er':'He','er':'he','Sie':'She/They','sie':'she/they',
  'Wir':'We','wir':'we','bin':'am','ist':'is','sind':'are','hat':'has','habe':'have',
  'der':'the','die':'the','das':'the','ein':'a','eine':'a','einen':'a','einem':'a',
  'und':'and','oder':'or','aber':'but','nicht':'not','kein':'no','keine':'no',
  'mit':'with','für':'for','auf':'on','in':'in','an':'at','zu':'to','von':'from','nach':'to/after',
  'mein':'my','dein':'your','sein':'his','ihr':'her','unser':'our',
  'gut':'good','schlecht':'bad','groß':'big','klein':'small','neu':'new','alt':'old',
  'hier':'here','dort':'there','jetzt':'now','heute':'today','morgen':'tomorrow','gestern':'yesterday',
  'sehr':'very','auch':'also','noch':'still','schon':'already','immer':'always','nie':'never',
  'was':'what','wo':'where','wann':'when','wie':'how','warum':'why','wer':'who',
  'ja':'yes','nein':'no','bitte':'please','danke':'thanks',
  'gehen':'to go','kommen':'to come','machen':'to make','sagen':'to say','geben':'to give',
  'müssen':'must','können':'can','wollen':'want','sollen':'should','dürfen':'may',
  'Arzt':'doctor','Ärztin':'doctor(f)','Krankenhaus':'hospital','Medikament':'medication',
  'Schmerzen':'pain','Termin':'appointment','Rezept':'prescription','Apotheke':'pharmacy',
  'Blut':'blood','Fieber':'fever','Husten':'cough','krank':'sick','gesund':'healthy',
  'Wohnung':'apartment','Haus':'house','Miete':'rent','Zimmer':'room','Küche':'kitchen',
  'Bad':'bathroom','Schlafzimmer':'bedroom','Garten':'garden','Nachbar':'neighbor',
  'Tür':'door','Fenster':'window','Treppe':'stairs','Etage':'floor','Umzug':'move',
  'Arbeit':'work','Chef':'boss','Kollege':'colleague','Büro':'office','Meeting':'meeting',
  'Gehalt':'salary','Urlaub':'vacation','Projekt':'project','Aufgabe':'task',
  'Laden':'store','Preis':'price','Kasse':'checkout','Angebot':'offer','kaufen':'to buy',
  'Geld':'money','teuer':'expensive','billig':'cheap','zahlen':'to pay',
  'Bus':'bus','Zug':'train','Auto':'car','Fahrrad':'bicycle','Straße':'street',
  'Haltestelle':'stop','Fahrkarte':'ticket','Verspätung':'delay','fahren':'to drive/go',
  'Schule':'school','Universität':'university','Lehrer':'teacher','Student':'student',
  'lernen':'to learn','Prüfung':'exam','Kurs':'course','Buch':'book',
  'Familie':'family','Freund':'friend','Liebe':'love','Hochzeit':'wedding',
  'Kind':'child','Eltern':'parents','Bruder':'brother','Schwester':'sister',
  'Sport':'sport','Musik':'music','Buch':'book','Film':'movie','kochen':'to cook',
  'spielen':'to play','lesen':'to read','wandern':'to hike','schwimmen':'to swim',
  'Bank':'bank','Konto':'account','Rechnung':'bill','Steuer':'tax','sparen':'to save',
  'Polizei':'police','Feuer':'fire','Hilfe':'help','Notfall':'emergency','Unfall':'accident',
  'rufen':'to call','schnell':'fast/quick','sofort':'immediately','gefährlich':'dangerous',
  'muss':'must','kann':'can','will':'want','soll':'should',
  'Die':'the','Der':'the','Das':'the','Ein':'a','Eine':'a',
  'Mein':'my','Dein':'your','Ihr':'your/her','Unser':'our',
  'Bitte':'please','Danke':'thanks','Ja':'yes','Nein':'no',
  'Wo':'where','Was':'what','Wie':'how','Wann':'when','Warum':'why',
  'Hier':'here','Dort':'there','Jetzt':'now','Heute':'today','Morgen':'tomorrow',
  'Sehr':'very','Auch':'also','Noch':'still','Schon':'already',
};

function translateWord(german) {
  const clean = german.replace(/[.,!?;:"""()]/g, '');
  if (DICT[clean]) return DICT[clean];
  if (DICT[clean.toLowerCase()]) return DICT[clean.toLowerCase()];
  // Compound word heuristic: try suffix
  for (const [k, v] of Object.entries(DICT)) {
    if (clean.endsWith(k) && clean.length > k.length + 2) return v + '(compound)';
  }
  return clean.toLowerCase(); // fallback: return lowercase as phonetic hint
}

const CONTENT = [
  // HEALTHCARE (10)
  { topic:'healthcare', tone:'instructional', voice:'Daniel', difficulty:'beginner', title:'Beim Arzt', englishTitle:'At the Doctor', segments:[
    {de:'Ich habe einen Termin um zehn Uhr.',en:'I have an appointment at ten o\'clock.'},
    {de:'Mein Hals tut weh seit drei Tagen.',en:'My throat has been hurting for three days.'},
    {de:'Der Arzt untersucht mich gründlich.',en:'The doctor examines me thoroughly.'},
  ]},
  { topic:'healthcare', tone:'conversational', voice:'Vicki', difficulty:'beginner', title:'In der Apotheke', englishTitle:'At the Pharmacy', segments:[
    {de:'Ich brauche etwas gegen Kopfschmerzen.',en:'I need something for headaches.'},
    {de:'Haben Sie dieses Medikament ohne Rezept?',en:'Do you have this medication without a prescription?'},
    {de:'Wie oft soll ich die Tabletten nehmen?',en:'How often should I take the tablets?'},
    {de:'Danke für die Beratung.',en:'Thanks for the advice.'},
  ]},
  { topic:'healthcare', tone:'formal', voice:'Hannah', difficulty:'intermediate', title:'Krankenhausaufnahme', englishTitle:'Hospital Admission', segments:[
    {de:'Ich muss mich für eine Operation anmelden.',en:'I need to register for an operation.'},
    {de:'Bitte füllen Sie dieses Formular vollständig aus.',en:'Please fill out this form completely.'},
    {de:'Ihre Versicherungskarte benötigen wir ebenfalls.',en:'We also need your insurance card.'},
    {de:'Der Eingriff ist für morgen früh geplant.',en:'The procedure is scheduled for tomorrow morning.'},
  ]},
  { topic:'healthcare', tone:'informal', voice:'Daniel', difficulty:'beginner', title:'Erkältet', englishTitle:'Having a Cold', segments:[
    {de:'Mann, ich bin total erkältet.',en:'Man, I have a total cold.'},
    {de:'Meine Nase läuft die ganze Zeit.',en:'My nose is running all the time.'},
    {de:'Ich trinke heißen Tee mit Honig.',en:'I\'m drinking hot tea with honey.'},
  ]},
  { topic:'healthcare', tone:'humorous', voice:'Vicki', difficulty:'beginner', title:'Zahnarzt-Angst', englishTitle:'Fear of the Dentist', segments:[
    {de:'Ich gehe lieber zehnmal zum Friseur als einmal zum Zahnarzt.',en:'I\'d rather go to the hairdresser ten times than to the dentist once.'},
    {de:'Der Bohrer klingt wie eine kleine Hölle.',en:'The drill sounds like a little hell.'},
    {de:'Aber mein Zahn gibt mir keine Wahl.',en:'But my tooth gives me no choice.'},
    {de:'Wenigstens gibt es danach ein Eis.',en:'At least there\'s ice cream afterwards.'},
  ]},
  { topic:'healthcare', tone:'dramatic', voice:'Hannah', difficulty:'intermediate', title:'Der Notruf', englishTitle:'The Emergency Call', segments:[
    {de:'Mein Vater ist gestürzt und bewegt sich nicht!',en:'My father fell and is not moving!'},
    {de:'Bitte schicken Sie sofort einen Krankenwagen!',en:'Please send an ambulance immediately!'},
    {de:'Die Adresse ist Hauptstraße vierzehn.',en:'The address is Main Street fourteen.'},
    {de:'Ich bleibe bei ihm bis Sie kommen.',en:'I\'ll stay with him until you arrive.'},
  ]},
  { topic:'healthcare', tone:'motivational', voice:'Daniel', difficulty:'intermediate', title:'Nach der Operation', englishTitle:'After the Operation', segments:[
    {de:'Die Heilung braucht Zeit und Geduld.',en:'Healing takes time and patience.'},
    {de:'Jeden Tag werde ich ein bisschen stärker.',en:'Every day I get a little stronger.'},
    {de:'Mein Körper arbeitet hart für mich.',en:'My body is working hard for me.'},
  ]},
  { topic:'healthcare', tone:'factual', voice:'Vicki', difficulty:'advanced', title:'Gesundheitsvorsorge', englishTitle:'Preventive Healthcare', segments:[
    {de:'Ab fünfunddreißig Jahren empfiehlt sich ein jährlicher Gesundheitscheck.',en:'From thirty-five years, an annual health check is recommended.'},
    {de:'Die Krankenkasse übernimmt die Kosten für Vorsorgeuntersuchungen.',en:'The health insurance covers the costs of preventive examinations.'},
    {de:'Früherkennung kann Leben retten.',en:'Early detection can save lives.'},
  ]},
  { topic:'healthcare', tone:'storytelling', voice:'Hannah', difficulty:'intermediate', title:'Meine Großmutter', englishTitle:'My Grandmother', segments:[
    {de:'Meine Großmutter wurde neunzig Jahre alt.',en:'My grandmother lived to be ninety years old.'},
    {de:'Ihr Geheimnis war tägliches Spazierengehen.',en:'Her secret was daily walking.'},
    {de:'Sie sagte immer: Bewegung ist die beste Medizin.',en:'She always said: exercise is the best medicine.'},
    {de:'Ich versuche ihrem Beispiel zu folgen.',en:'I try to follow her example.'},
  ]},
  { topic:'healthcare', tone:'poetic', voice:'Daniel', difficulty:'advanced', title:'Genesung', englishTitle:'Recovery', segments:[
    {de:'Der Körper heilt wie die Erde im Frühling.',en:'The body heals like the earth in spring.'},
    {de:'Langsam kehrt die Kraft zurück wie Sonnenlicht.',en:'Slowly strength returns like sunlight.'},
    {de:'Jeder Atemzug ist ein kleines Wunder.',en:'Every breath is a small miracle.'},
  ]},
  // HOUSING (10)
  { topic:'housing', tone:'instructional', voice:'Vicki', difficulty:'beginner', title:'Wohnung suchen', englishTitle:'Apartment Hunting', segments:[
    {de:'Ich suche eine Zweizimmerwohnung in der Stadt.',en:'I\'m looking for a two-room apartment in the city.'},
    {de:'Die Miete sollte unter achthundert Euro liegen.',en:'The rent should be under eight hundred euros.'},
    {de:'Eine Einbauküche wäre ideal.',en:'A fitted kitchen would be ideal.'},
  ]},
  { topic:'housing', tone:'conversational', voice:'Hannah', difficulty:'beginner', title:'Der neue Nachbar', englishTitle:'The New Neighbor', segments:[
    {de:'Hallo, ich bin gerade eingezogen.',en:'Hello, I just moved in.'},
    {de:'Freut mich, Sie kennenzulernen.',en:'Nice to meet you.'},
    {de:'Wissen Sie wo die Mülltonnen stehen?',en:'Do you know where the trash bins are?'},
    {de:'Vielen Dank für Ihre Hilfe!',en:'Thank you so much for your help!'},
  ]},
  { topic:'housing', tone:'formal', voice:'Daniel', difficulty:'advanced', title:'Mietvertrag', englishTitle:'Rental Agreement', segments:[
    {de:'Der Mietvertrag läuft über zwei Jahre mit Kündigungsfrist von drei Monaten.',en:'The lease runs for two years with a three-month notice period.'},
    {de:'Die Kaution beträgt drei Monatsmieten.',en:'The deposit is three months\' rent.'},
    {de:'Haustiere sind nur mit schriftlicher Genehmigung erlaubt.',en:'Pets are only allowed with written permission.'},
  ]},
  { topic:'housing', tone:'informal', voice:'Vicki', difficulty:'beginner', title:'WG-Leben', englishTitle:'Shared Apartment Life', segments:[
    {de:'Wer hat das letzte Bier getrunken?',en:'Who drank the last beer?'},
    {de:'Der Abwasch steht seit Tagen da.',en:'The dishes have been sitting there for days.'},
    {de:'Können wir einen Putzplan machen?',en:'Can we make a cleaning schedule?'},
  ]},
  { topic:'housing', tone:'humorous', voice:'Hannah', difficulty:'beginner', title:'Der Handwerker', englishTitle:'The Repairman', segments:[
    {de:'Der Handwerker kommt zwischen acht und fünfzehn Uhr.',en:'The repairman comes between eight and three o\'clock.'},
    {de:'Ich warte den ganzen Tag.',en:'I wait all day.'},
    {de:'Er klopft um vierzehn Uhr neunundfünfzig.',en:'He knocks at two fifty-nine.'},
    {de:'Natürlich fehlt ihm ein Werkzeug.',en:'Of course he\'s missing a tool.'},
  ]},
  { topic:'housing', tone:'dramatic', voice:'Daniel', difficulty:'intermediate', title:'Wasserschaden', englishTitle:'Water Damage', segments:[
    {de:'Wasser tropft von der Decke!',en:'Water is dripping from the ceiling!'},
    {de:'Der ganze Boden ist nass.',en:'The entire floor is wet.'},
    {de:'Ich muss sofort den Vermieter anrufen.',en:'I must call the landlord immediately.'},
    {de:'Meine Möbel sind in Gefahr.',en:'My furniture is in danger.'},
  ]},
  { topic:'housing', tone:'motivational', voice:'Vicki', difficulty:'intermediate', title:'Erste eigene Wohnung', englishTitle:'First Own Apartment', segments:[
    {de:'Endlich habe ich meinen eigenen Platz.',en:'Finally I have my own place.'},
    {de:'Jedes Möbelstück erzählt meine Geschichte.',en:'Every piece of furniture tells my story.'},
    {de:'Ich gestalte mein Leben selbst.',en:'I shape my own life.'},
  ]},
  { topic:'housing', tone:'factual', voice:'Hannah', difficulty:'advanced', title:'Energieeffizienz', englishTitle:'Energy Efficiency', segments:[
    {de:'Gebäude mit Energieausweis Klasse A verbrauchen unter fünfzig Kilowattstunden pro Quadratmeter.',en:'Buildings with energy certificate class A consume under fifty kilowatt hours per square meter.'},
    {de:'Dreifachverglasung reduziert den Wärmeverlust um sechzig Prozent.',en:'Triple glazing reduces heat loss by sixty percent.'},
    {de:'Staatliche Förderungen unterstützen energetische Sanierungen.',en:'Government subsidies support energy renovations.'},
  ]},
  { topic:'housing', tone:'storytelling', voice:'Daniel', difficulty:'intermediate', title:'Das alte Haus', englishTitle:'The Old House', segments:[
    {de:'Das Haus meiner Großeltern steht seit hundert Jahren.',en:'My grandparents\' house has stood for a hundred years.'},
    {de:'Jede Treppenstufe knarrt auf ihre eigene Art.',en:'Every stair step creaks in its own way.'},
    {de:'Im Dachboden fanden wir alte Briefe aus dem Krieg.',en:'In the attic we found old letters from the war.'},
    {de:'Dieses Haus bewahrt Erinnerungen wie ein Tresor.',en:'This house preserves memories like a vault.'},
  ]},
  { topic:'housing', tone:'poetic', voice:'Vicki', difficulty:'advanced', title:'Zuhause', englishTitle:'Home', segments:[
    {de:'Zuhause ist wo das Herz zur Ruhe kommt.',en:'Home is where the heart finds peace.'},
    {de:'Vier Wände die mich vor der Welt beschützen.',en:'Four walls that protect me from the world.'},
    {de:'Im Licht der Lampe finde ich mich selbst.',en:'In the light of the lamp I find myself.'},
  ]},
  // WORKPLACE (10)
  { topic:'workplace', tone:'instructional', voice:'Hannah', difficulty:'intermediate', title:'Bewerbungsgespräch', englishTitle:'Job Interview', segments:[
    {de:'Erzählen Sie uns etwas über sich selbst.',en:'Tell us something about yourself.'},
    {de:'Warum möchten Sie bei uns arbeiten?',en:'Why do you want to work with us?'},
    {de:'Was sind Ihre größten Stärken?',en:'What are your greatest strengths?'},
    {de:'Haben Sie noch Fragen an uns?',en:'Do you have any questions for us?'},
  ]},
  { topic:'workplace', tone:'conversational', voice:'Daniel', difficulty:'beginner', title:'Mittagspause', englishTitle:'Lunch Break', segments:[
    {de:'Kommst du mit in die Kantine?',en:'Are you coming to the cafeteria?'},
    {de:'Das Essen ist heute ziemlich gut.',en:'The food is pretty good today.'},
    {de:'Ich brauche dringend einen Kaffee danach.',en:'I desperately need a coffee afterwards.'},
  ]},
  { topic:'workplace', tone:'formal', voice:'Vicki', difficulty:'advanced', title:'Geschäftsemail', englishTitle:'Business Email', segments:[
    {de:'Sehr geehrte Frau Müller, vielen Dank für Ihre Nachricht.',en:'Dear Mrs. Müller, thank you very much for your message.'},
    {de:'Bezüglich Ihrer Anfrage möchte ich Folgendes mitteilen.',en:'Regarding your inquiry, I would like to communicate the following.'},
    {de:'Für weitere Fragen stehe ich Ihnen gerne zur Verfügung.',en:'I am happy to be available for further questions.'},
    {de:'Mit freundlichen Grüßen.',en:'With kind regards.'},
  ]},
  { topic:'workplace', tone:'informal', voice:'Hannah', difficulty:'beginner', title:'Der Drucker', englishTitle:'The Printer', segments:[
    {de:'Der Drucker spinnt mal wieder.',en:'The printer is acting up again.'},
    {de:'Es blinkt rot aber niemand weiß warum.',en:'It blinks red but nobody knows why.'},
    {de:'Ich drucke einfach im anderen Stockwerk.',en:'I\'ll just print on another floor.'},
  ]},
  { topic:'workplace', tone:'humorous', voice:'Daniel', difficulty:'intermediate', title:'Meeting-Marathon', englishTitle:'Meeting Marathon', segments:[
    {de:'Heute habe ich sechs Meetings hintereinander.',en:'Today I have six meetings in a row.'},
    {de:'In drei davon bin ich nur zum Zuhören.',en:'In three of them I\'m just there to listen.'},
    {de:'Mein Kaffee ist längst kalt geworden.',en:'My coffee has long gone cold.'},
    {de:'Das nächste Meeting hätte eine Email sein können.',en:'The next meeting could have been an email.'},
  ]},
  { topic:'workplace', tone:'dramatic', voice:'Vicki', difficulty:'intermediate', title:'Die Deadline', englishTitle:'The Deadline', segments:[
    {de:'Das Projekt muss morgen fertig sein!',en:'The project must be done tomorrow!'},
    {de:'Wir arbeiten seit Stunden ohne Pause.',en:'We\'ve been working for hours without a break.'},
    {de:'Der Chef erwartet perfekte Ergebnisse.',en:'The boss expects perfect results.'},
    {de:'Irgendwie schaffen wir es immer.',en:'Somehow we always manage.'},
  ]},
  { topic:'workplace', tone:'motivational', voice:'Hannah', difficulty:'beginner', title:'Erster Arbeitstag', englishTitle:'First Day at Work', segments:[
    {de:'Heute beginnt ein neues Kapitel.',en:'Today a new chapter begins.'},
    {de:'Alle sind freundlich und hilfsbereit.',en:'Everyone is friendly and helpful.'},
    {de:'Ich werde jeden Tag besser.',en:'I will get better every day.'},
  ]},
  { topic:'workplace', tone:'factual', voice:'Daniel', difficulty:'advanced', title:'Arbeitsrecht', englishTitle:'Employment Law', segments:[
    {de:'Die gesetzliche Kündigungsfrist beträgt vier Wochen.',en:'The legal notice period is four weeks.'},
    {de:'Arbeitnehmer haben Anspruch auf mindestens zwanzig Urlaubstage.',en:'Employees are entitled to at least twenty vacation days.'},
    {de:'Überstunden müssen dokumentiert und ausgeglichen werden.',en:'Overtime must be documented and compensated.'},
  ]},
  { topic:'workplace', tone:'storytelling', voice:'Vicki', difficulty:'intermediate', title:'Die Beförderung', englishTitle:'The Promotion', segments:[
    {de:'Drei Jahre lang habe ich auf diesen Moment gewartet.',en:'For three years I\'ve waited for this moment.'},
    {de:'Mein Chef rief mich in sein Büro.',en:'My boss called me into his office.'},
    {de:'Ab nächsten Monat leite ich das ganze Team.',en:'Starting next month I lead the whole team.'},
    {de:'Ich bin stolz und nervös zugleich.',en:'I am proud and nervous at the same time.'},
  ]},
  { topic:'workplace', tone:'poetic', voice:'Hannah', difficulty:'advanced', title:'Feierabend', englishTitle:'End of Work', segments:[
    {de:'Die Uhr schlägt sechs und die Gedanken fliegen davon.',en:'The clock strikes six and thoughts fly away.'},
    {de:'Der Schreibtisch ruht bis morgen still.',en:'The desk rests quietly until tomorrow.'},
    {de:'Draußen wartet das Leben in bunten Farben.',en:'Outside life waits in colorful hues.'},
  ]},
  // SHOPPING (10)
  { topic:'shopping', tone:'instructional', voice:'Daniel', difficulty:'beginner', title:'Im Supermarkt', englishTitle:'At the Supermarket', segments:[
    {de:'Nehmen Sie einen Einkaufswagen am Eingang.',en:'Take a shopping cart at the entrance.'},
    {de:'Obst und Gemüse finden Sie links.',en:'You\'ll find fruit and vegetables on the left.'},
    {de:'An der Kasse können Sie bar oder mit Karte zahlen.',en:'At the checkout you can pay cash or by card.'},
  ]},
  { topic:'shopping', tone:'conversational', voice:'Vicki', difficulty:'beginner', title:'Auf dem Flohmarkt', englishTitle:'At the Flea Market', segments:[
    {de:'Was kostet diese alte Lampe?',en:'How much is this old lamp?'},
    {de:'Können Sie ein bisschen im Preis runtergehen?',en:'Can you come down a bit in price?'},
    {de:'Für fünf Euro nehme ich sie!',en:'For five euros I\'ll take it!'},
    {de:'Das war ein echtes Schnäppchen.',en:'That was a real bargain.'},
  ]},
  { topic:'shopping', tone:'formal', voice:'Hannah', difficulty:'intermediate', title:'Reklamation', englishTitle:'Complaint', segments:[
    {de:'Ich möchte diesen Artikel reklamieren.',en:'I would like to make a complaint about this item.'},
    {de:'Das Gerät funktioniert seit dem Kauf nicht richtig.',en:'The device has not been working properly since purchase.'},
    {de:'Hier ist meine Quittung vom dritten Mai.',en:'Here is my receipt from the third of May.'},
    {de:'Ich hätte gerne eine Erstattung.',en:'I would like a refund.'},
  ]},
  { topic:'shopping', tone:'informal', voice:'Daniel', difficulty:'beginner', title:'Online bestellen', englishTitle:'Ordering Online', segments:[
    {de:'Ich bestelle fast alles im Internet.',en:'I order almost everything online.'},
    {de:'Die Lieferung kommt meistens am nächsten Tag.',en:'Delivery usually comes the next day.'},
    {de:'Rücksendung ist zum Glück kostenlos.',en:'Returns are luckily free.'},
  ]},
  { topic:'shopping', tone:'humorous', voice:'Vicki', difficulty:'beginner', title:'Schnäppchenjäger', englishTitle:'Bargain Hunter', segments:[
    {de:'Ich spare fünf Euro und fahre dafür zehn Kilometer.',en:'I save five euros and drive ten kilometers for it.'},
    {de:'Das Angebot war so gut, ich musste drei kaufen.',en:'The offer was so good, I had to buy three.'},
    {de:'Mein Schrank ist voll aber ich brauche alles.',en:'My closet is full but I need everything.'},
    {de:'Nächste Woche ist wieder Sale.',en:'Next week there\'s another sale.'},
  ]},
  { topic:'shopping', tone:'dramatic', voice:'Hannah', difficulty:'intermediate', title:'Ausverkauft!', englishTitle:'Sold Out!', segments:[
    {de:'Das letzte Stück liegt vor mir im Regal!',en:'The last piece is on the shelf in front of me!'},
    {de:'Eine andere Frau greift danach!',en:'Another woman reaches for it!'},
    {de:'Unsere Hände berühren sich gleichzeitig.',en:'Our hands touch at the same time.'},
    {de:'Wer war schneller?',en:'Who was faster?'},
  ]},
  { topic:'shopping', tone:'motivational', voice:'Daniel', difficulty:'intermediate', title:'Bewusst einkaufen', englishTitle:'Mindful Shopping', segments:[
    {de:'Kaufe nur was du wirklich brauchst.',en:'Only buy what you really need.'},
    {de:'Qualität ist besser als Quantität.',en:'Quality is better than quantity.'},
    {de:'Dein Geld ist deine Energie.',en:'Your money is your energy.'},
  ]},
  { topic:'shopping', tone:'factual', voice:'Vicki', difficulty:'advanced', title:'Verbraucherrechte', englishTitle:'Consumer Rights', segments:[
    {de:'In Deutschland gilt ein gesetzliches Widerrufsrecht von vierzehn Tagen.',en:'In Germany there is a legal right of withdrawal of fourteen days.'},
    {de:'Die Gewährleistung beträgt zwei Jahre ab Kaufdatum.',en:'The warranty is two years from the date of purchase.'},
    {de:'Bei Onlinekäufen muss der Händler die Rücksendekosten übernehmen.',en:'For online purchases the retailer must cover return shipping costs.'},
  ]},
  { topic:'shopping', tone:'storytelling', voice:'Hannah', difficulty:'intermediate', title:'Der perfekte Mantel', englishTitle:'The Perfect Coat', segments:[
    {de:'Monatelang habe ich nach dem perfekten Wintermantel gesucht.',en:'For months I searched for the perfect winter coat.'},
    {de:'In einem kleinen Laden am Marktplatz fand ich ihn endlich.',en:'In a small shop at the market square I finally found it.'},
    {de:'Er passte wie angegossen und kostete fast nichts.',en:'It fit like a glove and cost almost nothing.'},
    {de:'Manchmal findet man Schätze wo man sie nicht erwartet.',en:'Sometimes you find treasures where you don\'t expect them.'},
  ]},
  { topic:'shopping', tone:'poetic', voice:'Daniel', difficulty:'advanced', title:'Der Marktstand', englishTitle:'The Market Stall', segments:[
    {de:'Farben leuchten im Morgenlicht am Marktstand.',en:'Colors glow in the morning light at the market stall.'},
    {de:'Der Duft von frischen Kräutern tanzt in der Luft.',en:'The scent of fresh herbs dances in the air.'},
    {de:'Jedes Stück Obst trägt die Wärme der Sonne.',en:'Every piece of fruit carries the warmth of the sun.'},
  ]},
  // TRANSPORTATION (10)
  { topic:'transportation', tone:'instructional', voice:'Vicki', difficulty:'beginner', title:'Fahrkarte kaufen', englishTitle:'Buying a Ticket', segments:[
    {de:'Wählen Sie Ihr Ziel auf dem Bildschirm.',en:'Select your destination on the screen.'},
    {de:'Drücken Sie auf Einzelfahrkarte oder Tageskarte.',en:'Press single ticket or day pass.'},
    {de:'Sie können mit Münzen oder Karte bezahlen.',en:'You can pay with coins or card.'},
    {de:'Vergessen Sie nicht die Fahrkarte zu entwerten.',en:'Don\'t forget to validate the ticket.'},
  ]},
  { topic:'transportation', tone:'conversational', voice:'Hannah', difficulty:'beginner', title:'Nach dem Weg fragen', englishTitle:'Asking for Directions', segments:[
    {de:'Entschuldigung, wie komme ich zum Bahnhof?',en:'Excuse me, how do I get to the train station?'},
    {de:'Gehen Sie geradeaus und dann links.',en:'Go straight ahead and then left.'},
    {de:'Es sind ungefähr zehn Minuten zu Fuß.',en:'It\'s about ten minutes on foot.'},
  ]},
  { topic:'transportation', tone:'formal', voice:'Daniel', difficulty:'advanced', title:'Beschwerde bei der Bahn', englishTitle:'Complaint to the Railway', segments:[
    {de:'Ich möchte eine Entschädigung für die Verspätung beantragen.',en:'I would like to apply for compensation for the delay.'},
    {de:'Mein Zug hatte einhundertzwanzig Minuten Verspätung.',en:'My train was one hundred twenty minutes late.'},
    {de:'Gemäß den Fahrgastrechten steht mir eine Erstattung zu.',en:'According to passenger rights I am entitled to a refund.'},
  ]},
  { topic:'transportation', tone:'informal', voice:'Vicki', difficulty:'beginner', title:'Fahrgemeinschaft', englishTitle:'Carpool', segments:[
    {de:'Fährst du morgen auch zur Arbeit?',en:'Are you also driving to work tomorrow?'},
    {de:'Wir können uns die Spritkosten teilen.',en:'We can split the gas costs.'},
    {de:'Ich hole dich um halb acht ab.',en:'I\'ll pick you up at half past seven.'},
  ]},
  { topic:'transportation', tone:'humorous', voice:'Hannah', difficulty:'intermediate', title:'Stau auf der Autobahn', englishTitle:'Traffic Jam on the Highway', segments:[
    {de:'Seit einer Stunde stehe ich auf der Autobahn.',en:'I\'ve been stuck on the highway for an hour.'},
    {de:'Das Navi sagt noch fünfzig Minuten.',en:'The GPS says fifty more minutes.'},
    {de:'Der Mann neben mir isst sein Mittagessen im Auto.',en:'The man next to me is eating his lunch in the car.'},
    {de:'Vielleicht sollte ich auch was essen.',en:'Maybe I should eat something too.'},
  ]},
  { topic:'transportation', tone:'dramatic', voice:'Daniel', difficulty:'intermediate', title:'Letzter Zug', englishTitle:'Last Train', segments:[
    {de:'Der letzte Zug fährt in drei Minuten!',en:'The last train leaves in three minutes!'},
    {de:'Ich renne die Treppen hinunter zum Gleis.',en:'I run down the stairs to the platform.'},
    {de:'Die Türen schließen sich langsam.',en:'The doors are slowly closing.'},
    {de:'Ich springe im letzten Moment hinein!',en:'I jump in at the last moment!'},
  ]},
  { topic:'transportation', tone:'motivational', voice:'Vicki', difficulty:'beginner', title:'Fahrrad statt Auto', englishTitle:'Bicycle Instead of Car', segments:[
    {de:'Jeden Tag fahre ich mit dem Fahrrad.',en:'Every day I ride my bicycle.'},
    {de:'Es ist gut für mich und die Umwelt.',en:'It\'s good for me and the environment.'},
    {de:'Am Anfang war es schwer, jetzt liebe ich es.',en:'At first it was hard, now I love it.'},
  ]},
  { topic:'transportation', tone:'factual', voice:'Hannah', difficulty:'advanced', title:'Öffentlicher Nahverkehr', englishTitle:'Public Transport', segments:[
    {de:'Das Deutschlandticket kostet neunundvierzig Euro pro Monat.',en:'The Germany ticket costs forty-nine euros per month.'},
    {de:'Es gilt bundesweit in allen Nahverkehrsmitteln.',en:'It is valid nationwide in all local transport.'},
    {de:'Fernverkehrszüge wie ICE und IC sind nicht inbegriffen.',en:'Long-distance trains like ICE and IC are not included.'},
  ]},
  { topic:'transportation', tone:'storytelling', voice:'Daniel', difficulty:'intermediate', title:'Die lange Reise', englishTitle:'The Long Journey', segments:[
    {de:'Von Hamburg nach München sind es sechs Stunden mit dem Zug.',en:'From Hamburg to Munich it\'s six hours by train.'},
    {de:'Ich beobachte die Landschaft die vorbeizieht.',en:'I watch the landscape passing by.'},
    {de:'Ein alter Mann erzählt mir seine Lebensgeschichte.',en:'An old man tells me his life story.'},
    {de:'Am Ende der Reise fühle ich mich reicher.',en:'At the end of the journey I feel richer.'},
  ]},
  { topic:'transportation', tone:'poetic', voice:'Vicki', difficulty:'advanced', title:'Unterwegs', englishTitle:'On the Way', segments:[
    {de:'Die Schienen singen ihr monotones Lied.',en:'The rails sing their monotonous song.'},
    {de:'Städte ziehen vorbei wie Bilder in einem Traum.',en:'Cities pass by like pictures in a dream.'},
    {de:'Jede Reise verändert den Reisenden.',en:'Every journey changes the traveler.'},
  ]},
  // EDUCATION (10)
  { topic:'education', tone:'instructional', voice:'Hannah', difficulty:'beginner', title:'Im Deutschkurs', englishTitle:'In the German Course', segments:[
    {de:'Bitte öffnen Sie Ihr Buch auf Seite zwölf.',en:'Please open your book to page twelve.'},
    {de:'Wiederholen Sie den Satz nach mir.',en:'Repeat the sentence after me.'},
    {de:'Die Hausaufgaben sind bis Freitag abzugeben.',en:'The homework is due by Friday.'},
  ]},
  { topic:'education', tone:'conversational', voice:'Daniel', difficulty:'beginner', title:'Neue Mitschüler', englishTitle:'New Classmates', segments:[
    {de:'Woher kommst du?',en:'Where are you from?'},
    {de:'Ich lerne seit drei Monaten Deutsch.',en:'I\'ve been learning German for three months.'},
    {de:'Wollen wir zusammen lernen?',en:'Do you want to study together?'},
    {de:'Meine Nummer ist null eins sieben zwei.',en:'My number is zero one seven two.'},
  ]},
  { topic:'education', tone:'formal', voice:'Vicki', difficulty:'advanced', title:'Universitätsanmeldung', englishTitle:'University Registration', segments:[
    {de:'Für die Immatrikulation benötigen Sie beglaubigte Zeugnisse.',en:'For enrollment you need certified transcripts.'},
    {de:'Die Bewerbungsfrist endet am fünfzehnten Juli.',en:'The application deadline ends on the fifteenth of July.'},
    {de:'Internationale Studenten müssen den TestDaF bestehen.',en:'International students must pass the TestDaF.'},
  ]},
  { topic:'education', tone:'informal', voice:'Hannah', difficulty:'beginner', title:'Prüfungsstress', englishTitle:'Exam Stress', segments:[
    {de:'Morgen ist die Prüfung und ich weiß nichts.',en:'Tomorrow is the exam and I know nothing.'},
    {de:'Ich habe die ganze Nacht gelernt.',en:'I studied all night.'},
    {de:'Mein Kopf ist komplett leer.',en:'My head is completely empty.'},
  ]},
  { topic:'education', tone:'humorous', voice:'Daniel', difficulty:'intermediate', title:'Deutsche Grammatik', englishTitle:'German Grammar', segments:[
    {de:'Der Dativ ist dem Genitiv sein Tod.',en:'The dative is the death of the genitive.'},
    {de:'Wer hat sich den Konjunktiv Zwei ausgedacht?',en:'Who came up with the subjunctive two?'},
    {de:'Trennbare Verben sind wie ein Puzzle.',en:'Separable verbs are like a puzzle.'},
    {de:'Ich verstehe es erst beim dritten Mal.',en:'I only understand it the third time.'},
  ]},
  { topic:'education', tone:'dramatic', voice:'Vicki', difficulty:'intermediate', title:'Die Prüfungsergebnisse', englishTitle:'The Exam Results', segments:[
    {de:'Heute werden die Noten veröffentlicht.',en:'Today the grades are being published.'},
    {de:'Mein Herz schlägt so schnell.',en:'My heart is beating so fast.'},
    {de:'Ich öffne langsam die Seite.',en:'I slowly open the page.'},
    {de:'Bestanden! Ich habe es geschafft!',en:'Passed! I did it!'},
  ]},
  { topic:'education', tone:'motivational', voice:'Hannah', difficulty:'beginner', title:'Nie zu spät', englishTitle:'Never Too Late', segments:[
    {de:'Es ist nie zu spät etwas Neues zu lernen.',en:'It\'s never too late to learn something new.'},
    {de:'Meine Oma studiert mit siebzig noch.',en:'My grandma is still studying at seventy.'},
    {de:'Jeder Tag bringt neue Möglichkeiten.',en:'Every day brings new opportunities.'},
  ]},
  { topic:'education', tone:'factual', voice:'Daniel', difficulty:'advanced', title:'Bildungssystem', englishTitle:'Education System', segments:[
    {de:'In Deutschland besteht Schulpflicht für neun Jahre.',en:'In Germany there is compulsory education for nine years.'},
    {de:'Nach der Grundschule gibt es drei weiterführende Schulformen.',en:'After elementary school there are three types of secondary school.'},
    {de:'Das duale Ausbildungssystem kombiniert Theorie und Praxis.',en:'The dual training system combines theory and practice.'},
  ]},
  { topic:'education', tone:'storytelling', voice:'Vicki', difficulty:'intermediate', title:'Mein Lieblingslehrer', englishTitle:'My Favorite Teacher', segments:[
    {de:'Herr Schmidt war mein Deutschlehrer in der achten Klasse.',en:'Mr. Schmidt was my German teacher in eighth grade.'},
    {de:'Er machte jede Stunde zu einem Abenteuer.',en:'He made every class an adventure.'},
    {de:'Durch ihn entdeckte ich meine Liebe zum Lesen.',en:'Through him I discovered my love of reading.'},
    {de:'Gute Lehrer verändern Leben.',en:'Good teachers change lives.'},
  ]},
  { topic:'education', tone:'poetic', voice:'Hannah', difficulty:'advanced', title:'Wissen', englishTitle:'Knowledge', segments:[
    {de:'Wissen ist ein Fluss der niemals stehenbleibt.',en:'Knowledge is a river that never stops.'},
    {de:'Jedes Buch öffnet ein Fenster zur Welt.',en:'Every book opens a window to the world.'},
    {de:'Im Lernen finden wir uns selbst.',en:'In learning we find ourselves.'},
  ]},
  // RELATIONSHIPS (10)
  { topic:'relationships', tone:'instructional', voice:'Daniel', difficulty:'intermediate', title:'Sich vorstellen', englishTitle:'Introducing Yourself', segments:[
    {de:'Sagen Sie zuerst Ihren Namen und woher Sie kommen.',en:'First say your name and where you come from.'},
    {de:'Erzählen Sie kurz was Sie beruflich machen.',en:'Briefly tell what you do professionally.'},
    {de:'Fragen Sie Ihr Gegenüber nach seinen Interessen.',en:'Ask the other person about their interests.'},
  ]},
  { topic:'relationships', tone:'conversational', voice:'Vicki', difficulty:'beginner', title:'Alte Freunde', englishTitle:'Old Friends', segments:[
    {de:'Wie lange haben wir uns nicht gesehen?',en:'How long has it been since we saw each other?'},
    {de:'Du siehst genau gleich aus!',en:'You look exactly the same!'},
    {de:'Lass uns bald wieder treffen.',en:'Let\'s meet again soon.'},
    {de:'Ich habe dich wirklich vermisst.',en:'I really missed you.'},
  ]},
  { topic:'relationships', tone:'formal', voice:'Hannah', difficulty:'advanced', title:'Geschäftspartner', englishTitle:'Business Partners', segments:[
    {de:'Es freut mich sehr Sie persönlich kennenzulernen.',en:'I am very pleased to meet you in person.'},
    {de:'Unsere Zusammenarbeit war bisher äußerst produktiv.',en:'Our collaboration has been extremely productive so far.'},
    {de:'Ich freue mich auf die weitere gemeinsame Arbeit.',en:'I look forward to further joint work.'},
  ]},
  { topic:'relationships', tone:'informal', voice:'Daniel', difficulty:'beginner', title:'Streit mit dem Mitbewohner', englishTitle:'Fight with Roommate', segments:[
    {de:'Du lässt immer deine Sachen überall liegen!',en:'You always leave your stuff lying around everywhere!'},
    {de:'Das stimmt doch gar nicht.',en:'That\'s not true at all.'},
    {de:'Okay, reden wir in Ruhe darüber.',en:'Okay, let\'s talk about it calmly.'},
  ]},
  { topic:'relationships', tone:'humorous', voice:'Vicki', difficulty:'intermediate', title:'Dating in Deutschland', englishTitle:'Dating in Germany', segments:[
    {de:'Er hat pünktlich um Punkt acht geklingelt.',en:'He rang the bell at exactly eight o\'clock sharp.'},
    {de:'Beim ersten Date hat er die Rechnung geteilt.',en:'On the first date he split the bill.'},
    {de:'Romantik auf Deutsch ist sehr effizient.',en:'Romance in German is very efficient.'},
    {de:'Aber irgendwie charmant.',en:'But somehow charming.'},
  ]},
  { topic:'relationships', tone:'dramatic', voice:'Hannah', difficulty:'intermediate', title:'Der Abschied', englishTitle:'The Farewell', segments:[
    {de:'Morgen fliegst du weg und ich bleibe hier.',en:'Tomorrow you fly away and I stay here.'},
    {de:'Tausend Kilometer werden zwischen uns liegen.',en:'A thousand kilometers will lie between us.'},
    {de:'Versprich mir dass du anrufst.',en:'Promise me that you will call.'},
    {de:'Wir sehen uns wieder, das weiß ich.',en:'We will see each other again, I know it.'},
  ]},
  { topic:'relationships', tone:'motivational', voice:'Daniel', difficulty:'beginner', title:'Neue Freunde finden', englishTitle:'Making New Friends', segments:[
    {de:'Sei offen für neue Menschen.',en:'Be open to new people.'},
    {de:'Ein Lächeln öffnet jede Tür.',en:'A smile opens every door.'},
    {de:'Gute Freundschaften brauchen Zeit.',en:'Good friendships take time.'},
  ]},
  { topic:'relationships', tone:'factual', voice:'Vicki', difficulty:'advanced', title:'Familienleben', englishTitle:'Family Life', segments:[
    {de:'Die durchschnittliche deutsche Familie hat ein bis zwei Kinder.',en:'The average German family has one to two children.'},
    {de:'Elternzeit kann bis zu drei Jahre dauern.',en:'Parental leave can last up to three years.'},
    {de:'Beide Elternteile teilen sich zunehmend die Kinderbetreuung.',en:'Both parents increasingly share childcare.'},
  ]},
  { topic:'relationships', tone:'storytelling', voice:'Hannah', difficulty:'intermediate', title:'Wie wir uns trafen', englishTitle:'How We Met', segments:[
    {de:'Es regnete und ich hatte keinen Schirm.',en:'It was raining and I had no umbrella.'},
    {de:'Ein Fremder bot mir seinen an.',en:'A stranger offered me his.'},
    {de:'Wir liefen zusammen durch den Regen.',en:'We walked together through the rain.'},
    {de:'Zehn Jahre später sind wir verheiratet.',en:'Ten years later we are married.'},
  ]},
  { topic:'relationships', tone:'poetic', voice:'Daniel', difficulty:'advanced', title:'Freundschaft', englishTitle:'Friendship', segments:[
    {de:'Ein Freund ist ein Spiegel in dem du dich erkennst.',en:'A friend is a mirror in which you recognize yourself.'},
    {de:'Gemeinsam getragenes Leid wird leichter.',en:'Shared sorrow becomes lighter.'},
    {de:'In der Stille des Verstehens liegt die tiefste Nähe.',en:'In the silence of understanding lies the deepest closeness.'},
  ]},
  // HOBBIES (10)
  { topic:'hobbies', tone:'instructional', voice:'Vicki', difficulty:'beginner', title:'Stricken lernen', englishTitle:'Learning to Knit', segments:[
    {de:'Nehmen Sie die Nadeln in beide Hände.',en:'Take the needles in both hands.'},
    {de:'Wickeln Sie den Faden um die rechte Nadel.',en:'Wrap the thread around the right needle.'},
    {de:'Ziehen Sie die Schlinge durch die Masche.',en:'Pull the loop through the stitch.'},
    {de:'Wiederholen Sie das bis die Reihe fertig ist.',en:'Repeat until the row is done.'},
  ]},
  { topic:'hobbies', tone:'conversational', voice:'Hannah', difficulty:'beginner', title:'Im Verein', englishTitle:'In the Club', segments:[
    {de:'Spielst du auch im Fußballverein?',en:'Do you also play in the football club?'},
    {de:'Wir trainieren jeden Dienstag und Donnerstag.',en:'We train every Tuesday and Thursday.'},
    {de:'Am Wochenende haben wir immer Spiele.',en:'On weekends we always have games.'},
  ]},
  { topic:'hobbies', tone:'formal', voice:'Daniel', difficulty:'intermediate', title:'Museumsführung', englishTitle:'Museum Tour', segments:[
    {de:'Willkommen im Deutschen Museum für Kunst und Geschichte.',en:'Welcome to the German Museum of Art and History.'},
    {de:'Die heutige Führung dauert etwa neunzig Minuten.',en:'Today\'s tour lasts about ninety minutes.'},
    {de:'Bitte berühren Sie die Ausstellungsstücke nicht.',en:'Please do not touch the exhibits.'},
    {de:'Haben Sie Fragen zu bestimmten Epochen?',en:'Do you have questions about specific eras?'},
  ]},
  { topic:'hobbies', tone:'informal', voice:'Vicki', difficulty:'beginner', title:'Gaming Abend', englishTitle:'Gaming Night', segments:[
    {de:'Bist du heute Abend online?',en:'Are you online tonight?'},
    {de:'Ich habe ein neues Spiel heruntergeladen.',en:'I downloaded a new game.'},
    {de:'Lass uns zusammen spielen!',en:'Let\'s play together!'},
  ]},
  { topic:'hobbies', tone:'humorous', voice:'Hannah', difficulty:'intermediate', title:'Mein Garten', englishTitle:'My Garden', segments:[
    {de:'Ich habe fünf Tomaten gepflanzt und eine überlebt.',en:'I planted five tomatoes and one survived.'},
    {de:'Die Schnecken feiern jede Nacht Party.',en:'The snails throw a party every night.'},
    {de:'Mein Basilikum ist schon wieder eingegangen.',en:'My basil has died again.'},
    {de:'Nächstes Jahr kaufe ich Plastikblumen.',en:'Next year I\'m buying plastic flowers.'},
  ]},
  { topic:'hobbies', tone:'dramatic', voice:'Daniel', difficulty:'intermediate', title:'Der Marathon', englishTitle:'The Marathon', segments:[
    {de:'Kilometer fünfunddreißig und meine Beine brennen.',en:'Kilometer thirty-five and my legs are burning.'},
    {de:'Jeder Schritt ist ein Kampf gegen mich selbst.',en:'Every step is a fight against myself.'},
    {de:'Das Ziel ist so nah und doch so fern.',en:'The finish line is so close yet so far.'},
    {de:'Ich gebe nicht auf!',en:'I won\'t give up!'},
  ]},
  { topic:'hobbies', tone:'motivational', voice:'Vicki', difficulty:'beginner', title:'Kreativ sein', englishTitle:'Being Creative', segments:[
    {de:'Jeder Mensch ist kreativ auf seine Art.',en:'Every person is creative in their own way.'},
    {de:'Fang einfach an, egal wie es aussieht.',en:'Just start, no matter how it looks.'},
    {de:'Der Prozess zählt, nicht das Ergebnis.',en:'The process counts, not the result.'},
  ]},
  { topic:'hobbies', tone:'factual', voice:'Hannah', difficulty:'advanced', title:'Vereinskultur', englishTitle:'Club Culture', segments:[
    {de:'In Deutschland gibt es über sechshunderttausend eingetragene Vereine.',en:'In Germany there are over six hundred thousand registered clubs.'},
    {de:'Sport ist die beliebteste Vereinskategorie.',en:'Sports is the most popular club category.'},
    {de:'Ehrenamtliches Engagement prägt das Vereinsleben.',en:'Voluntary engagement shapes club life.'},
  ]},
  { topic:'hobbies', tone:'storytelling', voice:'Daniel', difficulty:'intermediate', title:'Mein erstes Konzert', englishTitle:'My First Concert', segments:[
    {de:'Ich war sechzehn als ich mein erstes Konzert besuchte.',en:'I was sixteen when I attended my first concert.'},
    {de:'Die Halle war riesig und voller Menschen.',en:'The hall was huge and full of people.'},
    {de:'Als die Band spielte vergaß ich alles um mich herum.',en:'When the band played I forgot everything around me.'},
    {de:'Diese Nacht hat mein Leben verändert.',en:'That night changed my life.'},
  ]},
  { topic:'hobbies', tone:'poetic', voice:'Vicki', difficulty:'advanced', title:'Am Klavier', englishTitle:'At the Piano', segments:[
    {de:'Die Tasten warten still auf meine Finger.',en:'The keys wait quietly for my fingers.'},
    {de:'Jeder Ton erzählt was Worte nicht können.',en:'Every note tells what words cannot.'},
    {de:'In der Musik verliere ich mich und finde mich zugleich.',en:'In music I lose myself and find myself at the same time.'},
  ]},
  // FINANCE (10)
  { topic:'finance', tone:'instructional', voice:'Hannah', difficulty:'intermediate', title:'Konto eröffnen', englishTitle:'Opening an Account', segments:[
    {de:'Bringen Sie Ihren Personalausweis und eine Meldebescheinigung mit.',en:'Bring your ID card and a registration certificate.'},
    {de:'Wählen Sie zwischen Girokonto und Sparkonto.',en:'Choose between a checking account and a savings account.'},
    {de:'Die monatlichen Gebühren variieren je nach Bank.',en:'Monthly fees vary depending on the bank.'},
  ]},
  { topic:'finance', tone:'conversational', voice:'Daniel', difficulty:'beginner', title:'Geld leihen', englishTitle:'Borrowing Money', segments:[
    {de:'Kannst du mir zwanzig Euro leihen?',en:'Can you lend me twenty euros?'},
    {de:'Ich gebe es dir am Freitag zurück.',en:'I\'ll give it back to you on Friday.'},
    {de:'Mein Konto ist gerade leer.',en:'My account is empty right now.'},
    {de:'Danke, du rettest mir den Tag!',en:'Thanks, you\'re saving my day!'},
  ]},
  { topic:'finance', tone:'formal', voice:'Vicki', difficulty:'advanced', title:'Steuerberatung', englishTitle:'Tax Consultation', segments:[
    {de:'Ich möchte meine Steuererklärung professionell erstellen lassen.',en:'I would like to have my tax return prepared professionally.'},
    {de:'Welche Ausgaben kann ich als Werbungskosten absetzen?',en:'Which expenses can I deduct as business expenses?'},
    {de:'Die Frist für die Abgabe ist der einunddreißigste Juli.',en:'The deadline for submission is the thirty-first of July.'},
  ]},
  { topic:'finance', tone:'informal', voice:'Hannah', difficulty:'beginner', title:'Pleite am Monatsende', englishTitle:'Broke at Month End', segments:[
    {de:'Noch fünf Tage bis zum Gehalt.',en:'Five more days until payday.'},
    {de:'Im Kühlschrank ist nur noch Senf.',en:'There\'s only mustard left in the fridge.'},
    {de:'Wo ist das ganze Geld hin?',en:'Where did all the money go?'},
  ]},
  { topic:'finance', tone:'humorous', voice:'Daniel', difficulty:'intermediate', title:'Steuererklärung', englishTitle:'Tax Return', segments:[
    {de:'Ich verstehe dieses Formular einfach nicht.',en:'I simply don\'t understand this form.'},
    {de:'Was zum Teufel ist eine Anlage N?',en:'What the heck is an Appendix N?'},
    {de:'Mein Steuerberater verdient mehr als ich spare.',en:'My tax advisor earns more than I save.'},
    {de:'Nächstes Jahr fange ich früher an.',en:'Next year I\'ll start earlier.'},
  ]},
  { topic:'finance', tone:'dramatic', voice:'Vicki', difficulty:'intermediate', title:'Unerwartete Rechnung', englishTitle:'Unexpected Bill', segments:[
    {de:'Tausend Euro für die Heizungsreparatur!',en:'A thousand euros for the heating repair!'},
    {de:'Das war nicht in meinem Budget.',en:'That was not in my budget.'},
    {de:'Ich muss sofort einen Plan machen.',en:'I must make a plan immediately.'},
    {de:'Meine Ersparnisse reichen gerade so.',en:'My savings are just barely enough.'},
  ]},
  { topic:'finance', tone:'motivational', voice:'Hannah', difficulty:'beginner', title:'Sparen lernen', englishTitle:'Learning to Save', segments:[
    {de:'Auch kleine Beträge machen einen Unterschied.',en:'Even small amounts make a difference.'},
    {de:'Setze dir ein konkretes Sparziel.',en:'Set yourself a concrete savings goal.'},
    {de:'In einem Jahr wirst du stolz auf dich sein.',en:'In one year you will be proud of yourself.'},
  ]},
  { topic:'finance', tone:'factual', voice:'Daniel', difficulty:'advanced', title:'Altersvorsorge', englishTitle:'Retirement Planning', segments:[
    {de:'Die gesetzliche Rente reicht für die meisten Menschen nicht aus.',en:'The state pension is not sufficient for most people.'},
    {de:'Private Vorsorge sollte möglichst früh beginnen.',en:'Private provision should begin as early as possible.'},
    {de:'ETF-Sparpläne bieten eine kostengünstige Anlagemöglichkeit.',en:'ETF savings plans offer a cost-effective investment option.'},
  ]},
  { topic:'finance', tone:'storytelling', voice:'Vicki', difficulty:'intermediate', title:'Mein erster Lohn', englishTitle:'My First Paycheck', segments:[
    {de:'Ich war achtzehn als ich mein erstes Gehalt bekam.',en:'I was eighteen when I received my first salary.'},
    {de:'Vierhundert Euro für vier Wochen Arbeit.',en:'Four hundred euros for four weeks of work.'},
    {de:'Ich fühlte mich zum ersten Mal unabhängig.',en:'I felt independent for the first time.'},
    {de:'Die Hälfte habe ich sofort ausgegeben.',en:'I immediately spent half of it.'},
  ]},
  { topic:'finance', tone:'poetic', voice:'Hannah', difficulty:'advanced', title:'Der Wert der Dinge', englishTitle:'The Value of Things', segments:[
    {de:'Geld fließt durch unsere Hände wie Wasser.',en:'Money flows through our hands like water.'},
    {de:'Was bleibt ist nicht was wir kaufen sondern was wir teilen.',en:'What remains is not what we buy but what we share.'},
    {de:'Reichtum misst sich nicht in Zahlen auf dem Konto.',en:'Wealth is not measured in numbers in the account.'},
  ]},
  // EMERGENCIES (10)
  { topic:'emergencies', tone:'instructional', voice:'Daniel', difficulty:'beginner', title:'Notruf wählen', englishTitle:'Dialing Emergency', segments:[
    {de:'Bei Feuer oder Unfall wählen Sie die eins eins zwei.',en:'For fire or accident dial one one two.'},
    {de:'Sagen Sie wo Sie sind und was passiert ist.',en:'Say where you are and what happened.'},
    {de:'Bleiben Sie ruhig und sprechen Sie langsam.',en:'Stay calm and speak slowly.'},
    {de:'Legen Sie nicht auf bis die Leitstelle sagt.',en:'Don\'t hang up until the control center says so.'},
  ]},
  { topic:'emergencies', tone:'conversational', voice:'Vicki', difficulty:'beginner', title:'Schlüssel vergessen', englishTitle:'Forgot Keys', segments:[
    {de:'Oh nein, meine Schlüssel sind drin!',en:'Oh no, my keys are inside!'},
    {de:'Hast du vielleicht einen Ersatzschlüssel?',en:'Do you maybe have a spare key?'},
    {de:'Ich muss wohl den Schlüsseldienst rufen.',en:'I\'ll probably have to call the locksmith.'},
  ]},
  { topic:'emergencies', tone:'formal', voice:'Hannah', difficulty:'advanced', title:'Polizeibericht', englishTitle:'Police Report', segments:[
    {de:'Ich möchte eine Anzeige wegen Diebstahls erstatten.',en:'I would like to file a report for theft.'},
    {de:'Der Vorfall ereignete sich gestern gegen achtzehn Uhr.',en:'The incident occurred yesterday around six PM.'},
    {de:'Meine Handtasche wurde im Bus entwendet.',en:'My handbag was stolen on the bus.'},
    {de:'Hier ist eine Liste der fehlenden Gegenstände.',en:'Here is a list of the missing items.'},
  ]},
  { topic:'emergencies', tone:'informal', voice:'Daniel', difficulty:'beginner', title:'Autopanne', englishTitle:'Car Breakdown', segments:[
    {de:'Mein Auto macht komische Geräusche.',en:'My car is making weird noises.'},
    {de:'Jetzt geht gar nichts mehr.',en:'Now nothing works at all.'},
    {de:'Ich stehe irgendwo auf der Landstraße.',en:'I\'m stuck somewhere on the country road.'},
  ]},
  { topic:'emergencies', tone:'humorous', voice:'Vicki', difficulty:'intermediate', title:'Falscher Alarm', englishTitle:'False Alarm', segments:[
    {de:'Der Rauchmelder piept weil ich Toast mache.',en:'The smoke detector beeps because I\'m making toast.'},
    {de:'Mein Nachbar klopft schon an die Tür.',en:'My neighbor is already knocking on the door.'},
    {de:'Die Feuerwehr braucht nicht zu kommen.',en:'The fire department doesn\'t need to come.'},
    {de:'Es ist nur mein Frühstück.',en:'It\'s just my breakfast.'},
  ]},
  { topic:'emergencies', tone:'dramatic', voice:'Hannah', difficulty:'intermediate', title:'Das Erdbeben', englishTitle:'The Earthquake', segments:[
    {de:'Der Boden fängt plötzlich an zu zittern!',en:'The ground suddenly starts to shake!'},
    {de:'Gläser fallen vom Regal!',en:'Glasses are falling from the shelf!'},
    {de:'Schnell unter den Tisch!',en:'Quick, under the table!'},
    {de:'Nach zwanzig Sekunden ist alles still.',en:'After twenty seconds everything is quiet.'},
  ]},
  { topic:'emergencies', tone:'motivational', voice:'Daniel', difficulty:'beginner', title:'Erste Hilfe', englishTitle:'First Aid', segments:[
    {de:'Jeder kann im Notfall helfen.',en:'Everyone can help in an emergency.'},
    {de:'Ein Erste-Hilfe-Kurs dauert nur einen Tag.',en:'A first aid course takes only one day.'},
    {de:'Dein Wissen kann ein Leben retten.',en:'Your knowledge can save a life.'},
  ]},
  { topic:'emergencies', tone:'factual', voice:'Vicki', difficulty:'advanced', title:'Notfallnummern', englishTitle:'Emergency Numbers', segments:[
    {de:'Die europaweite Notrufnummer ist die eins eins zwei.',en:'The Europe-wide emergency number is one one two.'},
    {de:'Für die Polizei gilt in Deutschland die eins eins null.',en:'For the police in Germany it\'s one one zero.'},
    {de:'Der ärztliche Bereitschaftsdienst ist unter eins eins sechs eins eins sieben erreichbar.',en:'The medical on-call service is reachable at one one six one one seven.'},
  ]},
  { topic:'emergencies', tone:'storytelling', voice:'Hannah', difficulty:'intermediate', title:'Die Überschwemmung', englishTitle:'The Flood', segments:[
    {de:'Das Wasser stieg innerhalb einer Stunde bis zur Haustür.',en:'The water rose to the front door within an hour.'},
    {de:'Wir packten nur das Wichtigste zusammen.',en:'We packed only the most important things.'},
    {de:'Die Nachbarn halfen sich gegenseitig.',en:'The neighbors helped each other.'},
    {de:'Zusammen überstanden wir diese Nacht.',en:'Together we survived that night.'},
  ]},
  { topic:'emergencies', tone:'poetic', voice:'Daniel', difficulty:'advanced', title:'Nach dem Sturm', englishTitle:'After the Storm', segments:[
    {de:'Der Sturm hat gewütet und nun herrscht Stille.',en:'The storm has raged and now silence reigns.'},
    {de:'Gebrochene Äste liegen wie vergessene Gedanken.',en:'Broken branches lie like forgotten thoughts.'},
    {de:'Doch aus jedem Schaden wächst neue Stärke.',en:'But from every damage grows new strength.'},
  ]},
];

function buildItem(entry) {
  const id = `v3-${entry.topic}-${randomUUID().slice(0, 8)}`;
  const segments = entry.segments.map((seg, i) => {
    const words = seg.de.split(/\s+/).map((w, wi) => ({
      german: w,
      english: translateWord(w),
      startTime: wi * 500,
      endTime: (wi + 1) * 500,
    }));
    return {
      pk: `CONTENT#${id}`, sk: `SEG#${i}`,
      segmentIndex: i, germanText: seg.de,
      englishTranslation: seg.en, words,
      startTime: i * 5000, endTime: (i + 1) * 5000,
    };
  });

  const maxScore = segments.reduce((sum, s) => sum + s.germanText.split(/\s+/).length * 10, 0);
  return {
    contentItem: {
      pk: `CONTENT#${id}`, sk: 'META', id, title: entry.title,
      englishTitle: entry.englishTitle,
      topic: entry.topic, difficulty: entry.difficulty,
      mediaType: 'audio-with-image', license: 'owned',
      sourceAttribution: 'AI-generated', monetizable: true,
      totalSegments: segments.length, maxScore,
      voiceId: entry.voice, tone: entry.tone,
      createdAt: new Date().toISOString(),
    },
    segments,
  };
}

function main() {
  const outDir = path.join(__dirname, '..', 'data', 'content');
  fs.mkdirSync(outDir, { recursive: true });
  let count = 0;
  for (const entry of CONTENT) {
    const data = buildItem(entry);
    fs.writeFileSync(path.join(outDir, `${data.contentItem.id}.json`), JSON.stringify(data, null, 2));
    count++;
    console.log(`[${count}/100] ✓ ${data.contentItem.id}: "${data.contentItem.title}" (${entry.topic}, ${entry.tone}, ${entry.voice}, ${entry.difficulty})`);
  }
  console.log(`\n=== Done! Generated ${count} items in ${outDir} ===`);
}

main();
