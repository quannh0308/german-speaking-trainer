/**
 * Generate 100 content items LOCALLY (no AWS needed).
 * Varied voices (Daniel, Vicki, Hannah) and tones.
 * Run: node scripts/generate-100-local.js
 * Then run generate-audio-v2.js with valid AWS creds to add audio.
 */
const { randomUUID } = require('crypto');
const fs = require('fs');
const path = require('path');

const VOICES = ['Daniel', 'Vicki', 'Hannah'];
const TONES = ['funny', 'serious', 'political', 'news', 'romantic', 'dramatic', 'casual', 'motivational', 'sarcastic', 'philosophical'];

const CONTENT = [
  // DAILY (10) - mixed tones
  { topic: 'daily', tone: 'casual', voice: 'Daniel', title: 'Mein Morgen', segments: [
    { de: 'Ich stehe um sieben Uhr auf.', en: 'I get up at seven o\'clock.' },
    { de: 'Der Kaffee schmeckt heute gut.', en: 'The coffee tastes good today.' },
    { de: 'Meine Katze schläft noch.', en: 'My cat is still sleeping.' },
    { de: 'Ich fahre mit dem Bus.', en: 'I take the bus.' },
  ]},
  { topic: 'daily', tone: 'funny', voice: 'Hannah', title: 'Chaos im Bad', segments: [
    { de: 'Die Zahnpasta ist leer.', en: 'The toothpaste is empty.' },
    { de: 'Mein Handtuch liegt im Garten.', en: 'My towel is in the garden.' },
    { de: 'Der Spiegel beschlägt immer.', en: 'The mirror always fogs up.' },
    { de: 'Ich dusche heute kalt.', en: 'I shower cold today.' },
  ]},
  { topic: 'daily', tone: 'motivational', voice: 'Vicki', title: 'Neuer Tag', segments: [
    { de: 'Heute wird ein guter Tag.', en: 'Today will be a good day.' },
    { de: 'Ich schaffe alles was ich will.', en: 'I can do anything I want.' },
    { de: 'Jeder Schritt zählt.', en: 'Every step counts.' },
  ]},
  { topic: 'daily', tone: 'serious', voice: 'Daniel', title: 'Die Nachbarn', segments: [
    { de: 'Mein Nachbar ist sehr laut.', en: 'My neighbor is very loud.' },
    { de: 'Er hört Musik bis Mitternacht.', en: 'He listens to music until midnight.' },
    { de: 'Ich spreche morgen mit ihm.', en: 'I will talk to him tomorrow.' },
    { de: 'Ruhe ist mir wichtig.', en: 'Quiet is important to me.' },
  ]},
  { topic: 'daily', tone: 'romantic', voice: 'Hannah', title: 'Sonntagmorgen', segments: [
    { de: 'Wir frühstücken zusammen.', en: 'We have breakfast together.' },
    { de: 'Die Sonne scheint ins Zimmer.', en: 'The sun shines into the room.' },
    { de: 'Du lächelst so schön.', en: 'You smile so beautifully.' },
  ]},
  { topic: 'daily', tone: 'sarcastic', voice: 'Daniel', title: 'Montag wieder', segments: [
    { de: 'Oh toll, schon wieder Montag.', en: 'Oh great, Monday again.' },
    { de: 'Der Wecker klingelt viel zu früh.', en: 'The alarm rings way too early.' },
    { de: 'Mein Chef ruft schon an.', en: 'My boss is already calling.' },
    { de: 'Welch eine Freude.', en: 'What a joy.' },
  ]},
  { topic: 'daily', tone: 'philosophical', voice: 'Vicki', title: 'Der Weg', segments: [
    { de: 'Zeit vergeht schnell.', en: 'Time passes quickly.' },
    { de: 'Was mache ich mit meinem Tag?', en: 'What do I do with my day?' },
    { de: 'Kleine Dinge machen glücklich.', en: 'Small things make you happy.' },
  ]},
  { topic: 'daily', tone: 'dramatic', voice: 'Hannah', title: 'Der letzte Bus', segments: [
    { de: 'Ich renne zur Haltestelle.', en: 'I run to the bus stop.' },
    { de: 'Der Bus fährt gerade ab!', en: 'The bus is just leaving!' },
    { de: 'Nein! Ich bin zu spät!', en: 'No! I am too late!' },
    { de: 'Der nächste kommt in einer Stunde.', en: 'The next one comes in an hour.' },
  ]},
  { topic: 'daily', tone: 'news', voice: 'Daniel', title: 'Stadtmeldungen', segments: [
    { de: 'Die Straßenbahn hat Verspätung.', en: 'The tram is delayed.' },
    { de: 'Ein neuer Supermarkt öffnet.', en: 'A new supermarket is opening.' },
    { de: 'Das Wetter bleibt warm.', en: 'The weather stays warm.' },
  ]},
  { topic: 'daily', tone: 'casual', voice: 'Vicki', title: 'Einkaufen gehen', segments: [
    { de: 'Ich brauche Milch und Brot.', en: 'I need milk and bread.' },
    { de: 'Der Laden ist gleich um die Ecke.', en: 'The store is right around the corner.' },
    { de: 'Ich nehme auch Schokolade mit.', en: 'I\'ll also take chocolate.' },
  ]},
  // TRAVEL (10)
  { topic: 'travel', tone: 'casual', voice: 'Hannah', title: 'Am Flughafen', segments: [
    { de: 'Mein Flug geht um zehn.', en: 'My flight is at ten.' },
    { de: 'Wo ist Gate B zwölf?', en: 'Where is Gate B twelve?' },
    { de: 'Ich habe meinen Pass dabei.', en: 'I have my passport with me.' },
  ]},
  { topic: 'travel', tone: 'dramatic', voice: 'Daniel', title: 'Verpasster Zug', segments: [
    { de: 'Der Zug ist weg!', en: 'The train is gone!' },
    { de: 'Ich stehe allein am Gleis.', en: 'I stand alone at the platform.' },
    { de: 'Mein Koffer ist noch drin!', en: 'My suitcase is still in there!' },
    { de: 'Was mache ich jetzt?', en: 'What do I do now?' },
  ]},
  { topic: 'travel', tone: 'funny', voice: 'Vicki', title: 'Im falschen Hotel', segments: [
    { de: 'Das ist nicht mein Zimmer.', en: 'This is not my room.' },
    { de: 'Warum liegt hier ein Hund?', en: 'Why is there a dog here?' },
    { de: 'Die Rezeption lacht nur.', en: 'The reception just laughs.' },
  ]},
  { topic: 'travel', tone: 'serious', voice: 'Daniel', title: 'Reisevorbereitung', segments: [
    { de: 'Ich packe meinen Koffer.', en: 'I pack my suitcase.' },
    { de: 'Der Reisepass muss gültig sein.', en: 'The passport must be valid.' },
    { de: 'Ich buche eine Versicherung.', en: 'I book insurance.' },
    { de: 'Alles ist organisiert.', en: 'Everything is organized.' },
  ]},
  { topic: 'travel', tone: 'motivational', voice: 'Hannah', title: 'Neue Orte', segments: [
    { de: 'Die Welt ist so groß.', en: 'The world is so big.' },
    { de: 'Jede Reise beginnt mit einem Schritt.', en: 'Every journey begins with a step.' },
    { de: 'Ich entdecke neue Kulturen.', en: 'I discover new cultures.' },
  ]},
  { topic: 'travel', tone: 'romantic', voice: 'Vicki', title: 'Paris zu zweit', segments: [
    { de: 'Wir gehen Hand in Hand.', en: 'We walk hand in hand.' },
    { de: 'Die Stadt leuchtet nachts.', en: 'The city glows at night.' },
    { de: 'Diesen Moment vergesse ich nie.', en: 'I will never forget this moment.' },
  ]},
  { topic: 'travel', tone: 'sarcastic', voice: 'Daniel', title: 'Flugverspätung', segments: [
    { de: 'Drei Stunden Verspätung, toll.', en: 'Three hours delay, great.' },
    { de: 'Der Flughafen hat kein WLAN.', en: 'The airport has no WiFi.' },
    { de: 'Mein Sandwich kostet zwölf Euro.', en: 'My sandwich costs twelve euros.' },
    { de: 'Urlaub fängt gut an.', en: 'Vacation starts well.' },
  ]},
  { topic: 'travel', tone: 'news', voice: 'Hannah', title: 'Reisehinweise', segments: [
    { de: 'Es gibt neue Regeln am Flughafen.', en: 'There are new rules at the airport.' },
    { de: 'Alle Reisenden brauchen einen Test.', en: 'All travelers need a test.' },
    { de: 'Die Grenzen sind wieder offen.', en: 'The borders are open again.' },
  ]},
  { topic: 'travel', tone: 'philosophical', voice: 'Vicki', title: 'Unterwegs sein', segments: [
    { de: 'Der Weg ist das Ziel.', en: 'The journey is the destination.' },
    { de: 'Reisen öffnet den Geist.', en: 'Travel opens the mind.' },
    { de: 'Wer reist, lernt sich selbst kennen.', en: 'Who travels, learns about themselves.' },
  ]},
  { topic: 'travel', tone: 'casual', voice: 'Daniel', title: 'Hostel Leben', segments: [
    { de: 'Das Bett ist ziemlich klein.', en: 'The bed is pretty small.' },
    { de: 'Mein Nachbar schnarcht laut.', en: 'My neighbor snores loudly.' },
    { de: 'Das Frühstück ist gratis.', en: 'Breakfast is free.' },
    { de: 'Ich treffe nette Leute.', en: 'I meet nice people.' },
  ]},
  // FOOD (10)
  { topic: 'food', tone: 'funny', voice: 'Hannah', title: 'Koch-Katastrophe', segments: [
    { de: 'Die Nudeln brennen an.', en: 'The noodles are burning.' },
    { de: 'Der Rauchmelder piept.', en: 'The smoke detector beeps.' },
    { de: 'Ich bestelle lieber Pizza.', en: 'I better order pizza.' },
  ]},
  { topic: 'food', tone: 'serious', voice: 'Daniel', title: 'Gesund essen', segments: [
    { de: 'Gemüse ist sehr wichtig.', en: 'Vegetables are very important.' },
    { de: 'Ich esse jeden Tag Obst.', en: 'I eat fruit every day.' },
    { de: 'Wasser trinken hilft dem Körper.', en: 'Drinking water helps the body.' },
    { de: 'Zucker ist nicht gesund.', en: 'Sugar is not healthy.' },
  ]},
  { topic: 'food', tone: 'casual', voice: 'Vicki', title: 'Im Café', segments: [
    { de: 'Ich hätte gern einen Kaffee.', en: 'I would like a coffee.' },
    { de: 'Das Croissant sieht lecker aus.', en: 'The croissant looks delicious.' },
    { de: 'Hier ist es so gemütlich.', en: 'It is so cozy here.' },
  ]},
  { topic: 'food', tone: 'dramatic', voice: 'Daniel', title: 'Das letzte Stück', segments: [
    { de: 'Nur noch ein Stück Kuchen!', en: 'Only one piece of cake left!' },
    { de: 'Wer hat den Rest gegessen?', en: 'Who ate the rest?' },
    { de: 'Das war MEIN Kuchen!', en: 'That was MY cake!' },
  ]},
  { topic: 'food', tone: 'romantic', voice: 'Hannah', title: 'Dinner für zwei', segments: [
    { de: 'Ich koche heute für dich.', en: 'I cook for you today.' },
    { de: 'Kerzen stehen auf dem Tisch.', en: 'Candles are on the table.' },
    { de: 'Der Wein ist perfekt.', en: 'The wine is perfect.' },
    { de: 'Lass uns den Abend genießen.', en: 'Let us enjoy the evening.' },
  ]},
  { topic: 'food', tone: 'sarcastic', voice: 'Vicki', title: 'Diät Tag eins', segments: [
    { de: 'Heute esse ich nur Salat.', en: 'Today I only eat salad.' },
    { de: 'Salat schmeckt wie Hoffnung.', en: 'Salad tastes like hope.' },
    { de: 'Neben mir isst jemand Burger.', en: 'Next to me someone eats a burger.' },
    { de: 'Morgen starte ich neu.', en: 'Tomorrow I start fresh.' },
  ]},
  { topic: 'food', tone: 'motivational', voice: 'Daniel', title: 'Kochen lernen', segments: [
    { de: 'Jeder kann kochen lernen.', en: 'Everyone can learn to cook.' },
    { de: 'Fang mit einfachen Rezepten an.', en: 'Start with simple recipes.' },
    { de: 'Übung macht den Meister.', en: 'Practice makes perfect.' },
  ]},
  { topic: 'food', tone: 'news', voice: 'Hannah', title: 'Neue Restaurants', segments: [
    { de: 'Ein veganes Restaurant öffnet.', en: 'A vegan restaurant is opening.' },
    { de: 'Die Preise steigen überall.', en: 'Prices are rising everywhere.' },
    { de: 'Bio-Essen wird beliebter.', en: 'Organic food becomes more popular.' },
  ]},
  { topic: 'food', tone: 'philosophical', voice: 'Vicki', title: 'Essen und Leben', segments: [
    { de: 'Man ist was man isst.', en: 'You are what you eat.' },
    { de: 'Essen verbindet Menschen.', en: 'Food connects people.' },
    { de: 'Jede Mahlzeit ist ein Geschenk.', en: 'Every meal is a gift.' },
  ]},
  { topic: 'food', tone: 'casual', voice: 'Daniel', title: 'Markt am Samstag', segments: [
    { de: 'Am Samstag gehe ich zum Markt.', en: 'On Saturday I go to the market.' },
    { de: 'Die Tomaten sind so frisch.', en: 'The tomatoes are so fresh.' },
    { de: 'Ich kaufe auch Käse und Brot.', en: 'I also buy cheese and bread.' },
    { de: 'Das riecht alles so gut.', en: 'Everything smells so good.' },
  ]},
  // SPORTS (10)
  { topic: 'sports', tone: 'motivational', voice: 'Daniel', title: 'Lauf weiter!', segments: [
    { de: 'Du kannst das schaffen!', en: 'You can do this!' },
    { de: 'Nur noch hundert Meter.', en: 'Just one hundred meters left.' },
    { de: 'Dein Körper ist stark.', en: 'Your body is strong.' },
  ]},
  { topic: 'sports', tone: 'dramatic', voice: 'Hannah', title: 'Das Finale', segments: [
    { de: 'Es steht eins zu eins.', en: 'The score is one to one.' },
    { de: 'Noch zwei Minuten zu spielen.', en: 'Two minutes left to play.' },
    { de: 'Er schießt... TOR!', en: 'He shoots... GOAL!' },
    { de: 'Die Fans schreien vor Freude.', en: 'The fans scream with joy.' },
  ]},
  { topic: 'sports', tone: 'casual', voice: 'Vicki', title: 'Im Fitnessstudio', segments: [
    { de: 'Ich gehe dreimal pro Woche.', en: 'I go three times per week.' },
    { de: 'Heute mache ich Yoga.', en: 'Today I do yoga.' },
    { de: 'Danach trinke ich einen Shake.', en: 'Afterwards I drink a shake.' },
  ]},
  { topic: 'sports', tone: 'funny', voice: 'Daniel', title: 'Erster Ski-Tag', segments: [
    { de: 'Ich falle sofort hin.', en: 'I fall down immediately.' },
    { de: 'Der Schnee ist überall.', en: 'The snow is everywhere.' },
    { de: 'Meine Brille beschlägt komplett.', en: 'My glasses fog up completely.' },
    { de: 'Ski fahren ist einfach, sagen sie.', en: 'Skiing is easy, they say.' },
  ]},
  { topic: 'sports', tone: 'serious', voice: 'Hannah', title: 'Training beginnt', segments: [
    { de: 'Disziplin ist der Schlüssel.', en: 'Discipline is the key.' },
    { de: 'Ich trainiere jeden Morgen.', en: 'I train every morning.' },
    { de: 'Meine Ziele sind klar.', en: 'My goals are clear.' },
    { de: 'Erfolg braucht Geduld.', en: 'Success needs patience.' },
  ]},
  { topic: 'sports', tone: 'sarcastic', voice: 'Vicki', title: 'Fitness-Vorsatz', segments: [
    { de: 'Dieses Jahr jogge ich jeden Tag.', en: 'This year I jog every day.' },
    { de: 'Es ist erst der dritte Januar.', en: 'It is only January third.' },
    { de: 'Meine Couch ruft schon.', en: 'My couch is already calling.' },
  ]},
  { topic: 'sports', tone: 'news', voice: 'Daniel', title: 'Sportnachrichten', segments: [
    { de: 'Bayern München gewinnt wieder.', en: 'Bayern Munich wins again.' },
    { de: 'Der neue Rekord ist beeindruckend.', en: 'The new record is impressive.' },
    { de: 'Die Olympischen Spiele kommen bald.', en: 'The Olympic Games are coming soon.' },
  ]},
  { topic: 'sports', tone: 'romantic', voice: 'Hannah', title: 'Tanzkurs', segments: [
    { de: 'Wir lernen zusammen Tango.', en: 'We learn tango together.' },
    { de: 'Deine Hand liegt auf meiner.', en: 'Your hand rests on mine.' },
    { de: 'Die Musik ist wunderschön.', en: 'The music is beautiful.' },
    { de: 'Wir tanzen die ganze Nacht.', en: 'We dance all night.' },
  ]},
  { topic: 'sports', tone: 'philosophical', voice: 'Vicki', title: 'Warum Sport?', segments: [
    { de: 'Sport ist Freiheit für den Geist.', en: 'Sport is freedom for the mind.' },
    { de: 'Im Schweiß finden wir Klarheit.', en: 'In sweat we find clarity.' },
    { de: 'Der Körper trägt die Seele.', en: 'The body carries the soul.' },
  ]},
  { topic: 'sports', tone: 'casual', voice: 'Daniel', title: 'Fahrradtour', segments: [
    { de: 'Heute fahre ich ans Meer.', en: 'Today I ride to the sea.' },
    { de: 'Der Wind weht stark.', en: 'The wind blows hard.' },
    { de: 'Die Landschaft ist so schön.', en: 'The landscape is so beautiful.' },
    { de: 'Ich mache eine Pause im Dorf.', en: 'I take a break in the village.' },
  ]},
  // CULTURE (10)
  { topic: 'culture', tone: 'serious', voice: 'Hannah', title: 'Deutsche Geschichte', segments: [
    { de: 'Die Mauer fiel neunzehnachtundneunzig.', en: 'The wall fell in 1989.' },
    { de: 'Deutschland wurde wieder eins.', en: 'Germany became one again.' },
    { de: 'Viele Menschen feierten.', en: 'Many people celebrated.' },
  ]},
  { topic: 'culture', tone: 'casual', voice: 'Vicki', title: 'Weihnachtsmarkt', segments: [
    { de: 'Es riecht nach Glühwein.', en: 'It smells like mulled wine.' },
    { de: 'Die Lichter sind so schön.', en: 'The lights are so beautiful.' },
    { de: 'Ich kaufe kleine Geschenke.', en: 'I buy small gifts.' },
    { de: 'Meine Hände sind kalt.', en: 'My hands are cold.' },
  ]},
  { topic: 'culture', tone: 'funny', voice: 'Daniel', title: 'Oktoberfest', segments: [
    { de: 'Die Lederhose ist zu eng.', en: 'The leather pants are too tight.' },
    { de: 'Ein Liter Bier ist viel.', en: 'One liter of beer is a lot.' },
    { de: 'Ich verstehe die Musik nicht.', en: 'I don\'t understand the music.' },
    { de: 'Aber alle tanzen auf den Tischen.', en: 'But everyone dances on the tables.' },
  ]},
  { topic: 'culture', tone: 'dramatic', voice: 'Hannah', title: 'Die Oper', segments: [
    { de: 'Die Sängerin betritt die Bühne.', en: 'The singer enters the stage.' },
    { de: 'Ihre Stimme füllt den Raum.', en: 'Her voice fills the room.' },
    { de: 'Das Publikum hält den Atem an.', en: 'The audience holds its breath.' },
  ]},
  { topic: 'culture', tone: 'philosophical', voice: 'Vicki', title: 'Kunst und Sein', segments: [
    { de: 'Kunst drückt aus was Worte nicht können.', en: 'Art expresses what words cannot.' },
    { de: 'Jedes Bild erzählt eine Geschichte.', en: 'Every painting tells a story.' },
    { de: 'Schönheit liegt im Auge des Betrachters.', en: 'Beauty lies in the eye of the beholder.' },
  ]},
  { topic: 'culture', tone: 'news', voice: 'Daniel', title: 'Kulturmeldungen', segments: [
    { de: 'Das neue Museum eröffnet morgen.', en: 'The new museum opens tomorrow.' },
    { de: 'Ein Film aus Deutschland gewinnt.', en: 'A movie from Germany wins.' },
    { de: 'Das Theaterfestival beginnt im Juni.', en: 'The theater festival starts in June.' },
  ]},
  { topic: 'culture', tone: 'romantic', voice: 'Hannah', title: 'Musik der Liebe', segments: [
    { de: 'Dieses Lied erinnert mich an dich.', en: 'This song reminds me of you.' },
    { de: 'Wir haben es zusammen gehört.', en: 'We listened to it together.' },
    { de: 'Die Melodie bleibt im Herzen.', en: 'The melody stays in the heart.' },
  ]},
  { topic: 'culture', tone: 'sarcastic', voice: 'Vicki', title: 'Modernes Museum', segments: [
    { de: 'Das ist ein weißes Quadrat.', en: 'That is a white square.' },
    { de: 'Es kostet zwei Millionen Euro.', en: 'It costs two million euros.' },
    { de: 'Ich verstehe moderne Kunst nicht.', en: 'I don\'t understand modern art.' },
    { de: 'Mein Kind malt besser.', en: 'My child paints better.' },
  ]},
  { topic: 'culture', tone: 'motivational', voice: 'Daniel', title: 'Sprache lernen', segments: [
    { de: 'Jedes Wort öffnet eine Tür.', en: 'Every word opens a door.' },
    { de: 'Fehler sind der beste Lehrer.', en: 'Mistakes are the best teacher.' },
    { de: 'Sprechen macht mutig.', en: 'Speaking makes you brave.' },
  ]},
  { topic: 'culture', tone: 'casual', voice: 'Hannah', title: 'Kino Abend', segments: [
    { de: 'Welchen Film schauen wir?', en: 'Which movie do we watch?' },
    { de: 'Ich bringe Popcorn mit.', en: 'I bring popcorn.' },
    { de: 'Der Film war wirklich gut.', en: 'The movie was really good.' },
  ]},
  // TECHNOLOGY (10)
  { topic: 'technology', tone: 'casual', voice: 'Daniel', title: 'Neues Handy', segments: [
    { de: 'Mein neues Handy ist schnell.', en: 'My new phone is fast.' },
    { de: 'Die Kamera macht tolle Fotos.', en: 'The camera takes great photos.' },
    { de: 'Der Akku hält zwei Tage.', en: 'The battery lasts two days.' },
  ]},
  { topic: 'technology', tone: 'funny', voice: 'Vicki', title: 'Passwort vergessen', segments: [
    { de: 'Ich vergesse immer mein Passwort.', en: 'I always forget my password.' },
    { de: 'War es der Name meiner Katze?', en: 'Was it my cat\'s name?' },
    { de: 'Oder mein Geburtstag rückwärts?', en: 'Or my birthday backwards?' },
    { de: 'Ich klicke auf "Vergessen".', en: 'I click on "Forgot".' },
  ]},
  { topic: 'technology', tone: 'serious', voice: 'Hannah', title: 'Online Sicherheit', segments: [
    { de: 'Sichere Passwörter sind wichtig.', en: 'Secure passwords are important.' },
    { de: 'Klicke nicht auf fremde Links.', en: 'Don\'t click on unknown links.' },
    { de: 'Updates schützen den Computer.', en: 'Updates protect the computer.' },
  ]},
  { topic: 'technology', tone: 'dramatic', voice: 'Daniel', title: 'System Absturz', segments: [
    { de: 'Der Bildschirm wird schwarz!', en: 'The screen goes black!' },
    { de: 'Meine Arbeit ist nicht gespeichert!', en: 'My work is not saved!' },
    { de: 'Drei Stunden Arbeit weg!', en: 'Three hours of work gone!' },
    { de: 'Warum habe ich nicht gespeichert?', en: 'Why didn\'t I save?' },
  ]},
  { topic: 'technology', tone: 'sarcastic', voice: 'Vicki', title: 'Das Internet', segments: [
    { de: 'Das WLAN funktioniert mal wieder nicht.', en: 'The WiFi isn\'t working again.' },
    { de: 'Ich starte den Router zum dritten Mal.', en: 'I restart the router for the third time.' },
    { de: 'Dreißig Euro im Monat dafür.', en: 'Thirty euros a month for this.' },
  ]},
  { topic: 'technology', tone: 'motivational', voice: 'Daniel', title: 'Digital lernen', segments: [
    { de: 'Online lernen ist die Zukunft.', en: 'Online learning is the future.' },
    { de: 'Jede App macht dich schlauer.', en: 'Every app makes you smarter.' },
    { de: 'Technologie verbindet die Welt.', en: 'Technology connects the world.' },
  ]},
  { topic: 'technology', tone: 'news', voice: 'Hannah', title: 'Tech Nachrichten', segments: [
    { de: 'Das neue Smartphone erscheint morgen.', en: 'The new smartphone comes out tomorrow.' },
    { de: 'KI verändert unsere Arbeit.', en: 'AI is changing our work.' },
    { de: 'Roboter helfen im Haushalt.', en: 'Robots help in the household.' },
  ]},
  { topic: 'technology', tone: 'philosophical', voice: 'Vicki', title: 'Mensch und Maschine', segments: [
    { de: 'Brauchen wir so viel Technik?', en: 'Do we need so much technology?' },
    { de: 'Das Handy stiehlt unsere Zeit.', en: 'The phone steals our time.' },
    { de: 'Manchmal ist weniger mehr.', en: 'Sometimes less is more.' },
  ]},
  { topic: 'technology', tone: 'romantic', voice: 'Hannah', title: 'Video Anruf', segments: [
    { de: 'Ich sehe dein Gesicht am Bildschirm.', en: 'I see your face on the screen.' },
    { de: 'Du bist weit weg aber nah.', en: 'You are far away but close.' },
    { de: 'Technik hält uns zusammen.', en: 'Technology keeps us together.' },
  ]},
  { topic: 'technology', tone: 'casual', voice: 'Daniel', title: 'Social Media', segments: [
    { de: 'Ich poste ein Foto vom Essen.', en: 'I post a photo of the food.' },
    { de: 'Schon zwanzig Likes in einer Minute.', en: 'Already twenty likes in one minute.' },
    { de: 'Meine Oma kommentiert immer.', en: 'My grandma always comments.' },
    { de: 'Das macht mich glücklich.', en: 'That makes me happy.' },
  ]},
  // POLITICAL (10)
  { topic: 'political', tone: 'serious', voice: 'Daniel', title: 'Die Wahl', segments: [
    { de: 'Am Sonntag ist Wahltag.', en: 'On Sunday is election day.' },
    { de: 'Jede Stimme zählt.', en: 'Every vote counts.' },
    { de: 'Die Demokratie braucht uns alle.', en: 'Democracy needs all of us.' },
  ]},
  { topic: 'political', tone: 'news', voice: 'Hannah', title: 'Nachrichten heute', segments: [
    { de: 'Die Regierung hat einen Plan.', en: 'The government has a plan.' },
    { de: 'Neue Gesetze kommen im Herbst.', en: 'New laws come in autumn.' },
    { de: 'Die Opposition kritisiert.', en: 'The opposition criticizes.' },
    { de: 'Eine Debatte beginnt im Parlament.', en: 'A debate begins in parliament.' },
  ]},
  { topic: 'political', tone: 'sarcastic', voice: 'Vicki', title: 'Versprechen', segments: [
    { de: 'Der Politiker verspricht viel.', en: 'The politician promises a lot.' },
    { de: 'Wie jedes Jahr im September.', en: 'Like every year in September.' },
    { de: 'Mal sehen was wirklich passiert.', en: 'Let\'s see what actually happens.' },
  ]},
  { topic: 'political', tone: 'motivational', voice: 'Daniel', title: 'Engagement', segments: [
    { de: 'Deine Meinung ist wichtig.', en: 'Your opinion is important.' },
    { de: 'Geh wählen und verändere etwas.', en: 'Go vote and change something.' },
    { de: 'Gemeinsam sind wir stärker.', en: 'Together we are stronger.' },
  ]},
  { topic: 'political', tone: 'philosophical', voice: 'Hannah', title: 'Freiheit', segments: [
    { de: 'Was bedeutet Freiheit wirklich?', en: 'What does freedom really mean?' },
    { de: 'Alle Menschen sind gleich.', en: 'All people are equal.' },
    { de: 'Rechte brauchen auch Pflichten.', en: 'Rights also need duties.' },
  ]},
  { topic: 'political', tone: 'casual', voice: 'Vicki', title: 'Am Stammtisch', segments: [
    { de: 'Hast du die Nachrichten gesehen?', en: 'Did you see the news?' },
    { de: 'Alle reden über die Steuern.', en: 'Everyone talks about taxes.' },
    { de: 'Ich verstehe Politik kaum.', en: 'I barely understand politics.' },
    { de: 'Aber es betrifft uns alle.', en: 'But it affects all of us.' },
  ]},
  { topic: 'political', tone: 'dramatic', voice: 'Daniel', title: 'Die Entscheidung', segments: [
    { de: 'Heute entscheidet sich alles.', en: 'Today everything is decided.' },
    { de: 'Das Land wartet auf das Ergebnis.', en: 'The country waits for the result.' },
    { de: 'Die Spannung ist kaum auszuhalten.', en: 'The tension is barely bearable.' },
  ]},
  { topic: 'political', tone: 'funny', voice: 'Hannah', title: 'Wahlkampf', segments: [
    { de: 'Alle Politiker lächeln plötzlich.', en: 'All politicians suddenly smile.' },
    { de: 'Sie küssen sogar Babys.', en: 'They even kiss babies.' },
    { de: 'In einer Woche ist alles vergessen.', en: 'In one week everything is forgotten.' },
  ]},
  { topic: 'political', tone: 'news', voice: 'Vicki', title: 'Europa', segments: [
    { de: 'Die EU diskutiert neue Regeln.', en: 'The EU discusses new rules.' },
    { de: 'Alle Länder müssen zustimmen.', en: 'All countries must agree.' },
    { de: 'Das dauert oft sehr lange.', en: 'That often takes very long.' },
  ]},
  { topic: 'political', tone: 'serious', voice: 'Daniel', title: 'Klimapolitik', segments: [
    { de: 'Der Klimawandel ist real.', en: 'Climate change is real.' },
    { de: 'Wir brauchen schnelle Lösungen.', en: 'We need fast solutions.' },
    { de: 'Jedes Land muss handeln.', en: 'Every country must act.' },
    { de: 'Die Zeit läuft ab.', en: 'Time is running out.' },
  ]},
  // SCIENCE (10)
  { topic: 'science', tone: 'casual', voice: 'Hannah', title: 'Das Wetter', segments: [
    { de: 'Heute regnet es den ganzen Tag.', en: 'Today it rains all day.' },
    { de: 'Morgen kommt die Sonne zurück.', en: 'Tomorrow the sun comes back.' },
    { de: 'Der Wind wird stärker am Abend.', en: 'The wind gets stronger in the evening.' },
  ]},
  { topic: 'science', tone: 'serious', voice: 'Daniel', title: 'Unser Planet', segments: [
    { de: 'Die Erde ist über vier Milliarden Jahre alt.', en: 'The Earth is over four billion years old.' },
    { de: 'Wasser bedeckt siebzig Prozent.', en: 'Water covers seventy percent.' },
    { de: 'Wir müssen sie schützen.', en: 'We must protect it.' },
  ]},
  { topic: 'science', tone: 'funny', voice: 'Vicki', title: 'Tiere und wir', segments: [
    { de: 'Mein Hund ist schlauer als ich.', en: 'My dog is smarter than me.' },
    { de: 'Er öffnet den Kühlschrank allein.', en: 'He opens the fridge by himself.' },
    { de: 'Die Katze ignoriert uns beide.', en: 'The cat ignores us both.' },
  ]},
  { topic: 'science', tone: 'philosophical', voice: 'Hannah', title: 'Die Sterne', segments: [
    { de: 'Das Universum ist unendlich groß.', en: 'The universe is infinitely large.' },
    { de: 'Wir sind so klein darin.', en: 'We are so small in it.' },
    { de: 'Jeder Stern erzählt eine Geschichte.', en: 'Every star tells a story.' },
  ]},
  { topic: 'science', tone: 'news', voice: 'Daniel', title: 'Neue Entdeckung', segments: [
    { de: 'Forscher finden eine neue Tierart.', en: 'Researchers find a new animal species.' },
    { de: 'Sie lebt tief im Ozean.', en: 'It lives deep in the ocean.' },
    { de: 'Die Wissenschaft macht Fortschritte.', en: 'Science is making progress.' },
  ]},
  { topic: 'science', tone: 'dramatic', voice: 'Vicki', title: 'Das Gewitter', segments: [
    { de: 'Der Himmel wird dunkel.', en: 'The sky turns dark.' },
    { de: 'Ein Blitz erhellt die Nacht!', en: 'A lightning bolt lights up the night!' },
    { de: 'Der Donner rollt über das Land.', en: 'The thunder rolls across the land.' },
    { de: 'Der Regen prasselt auf das Dach.', en: 'The rain pounds on the roof.' },
  ]},
  { topic: 'science', tone: 'motivational', voice: 'Hannah', title: 'Neugier', segments: [
    { de: 'Fragen stellen macht schlau.', en: 'Asking questions makes you smart.' },
    { de: 'Die Natur hat so viele Geheimnisse.', en: 'Nature has so many secrets.' },
    { de: 'Entdecke die Welt um dich.', en: 'Discover the world around you.' },
  ]},
  { topic: 'science', tone: 'sarcastic', voice: 'Daniel', title: 'Experten sagen', segments: [
    { de: 'Experten sagen es wird kalt.', en: 'Experts say it will be cold.' },
    { de: 'Gestern sagten sie das Gegenteil.', en: 'Yesterday they said the opposite.' },
    { de: 'Ich nehme beide Jacken mit.', en: 'I take both jackets with me.' },
  ]},
  { topic: 'science', tone: 'casual', voice: 'Vicki', title: 'Im Garten', segments: [
    { de: 'Die Blumen wachsen so schnell.', en: 'The flowers grow so fast.' },
    { de: 'Bienen fliegen von Blüte zu Blüte.', en: 'Bees fly from flower to flower.' },
    { de: 'Die Natur ist wunderbar.', en: 'Nature is wonderful.' },
  ]},
  { topic: 'science', tone: 'romantic', voice: 'Hannah', title: 'Sternennacht', segments: [
    { de: 'Wir liegen im Gras und schauen hoch.', en: 'We lie in the grass and look up.' },
    { de: 'Die Sterne funkeln für uns.', en: 'The stars sparkle for us.' },
    { de: 'Die Nacht ist warm und still.', en: 'The night is warm and quiet.' },
  ]},
  // HUMOR (10)
  { topic: 'humor', tone: 'funny', voice: 'Daniel', title: 'Deutsche Pünktlichkeit', segments: [
    { de: 'Der Zug hat zwei Minuten Verspätung.', en: 'The train is two minutes late.' },
    { de: 'Alle beschweren sich sofort.', en: 'Everyone complains immediately.' },
    { de: 'Das ist eine Katastrophe!', en: 'This is a catastrophe!' },
    { de: 'In anderen Ländern lacht man darüber.', en: 'In other countries they laugh about it.' },
  ]},
  { topic: 'humor', tone: 'funny', voice: 'Hannah', title: 'Deutsche Bäckerei', segments: [
    { de: 'Es gibt hundert Sorten Brot.', en: 'There are a hundred types of bread.' },
    { de: 'Ich kenne nur fünf davon.', en: 'I only know five of them.' },
    { de: 'Die Verkäuferin wartet ungeduldig.', en: 'The saleswoman waits impatiently.' },
  ]},
  { topic: 'humor', tone: 'sarcastic', voice: 'Vicki', title: 'Deutsch lernen', segments: [
    { de: 'Der Die Das, ganz einfach.', en: 'Der Die Das, very easy.' },
    { de: 'Drei Artikel für ein Wort.', en: 'Three articles for one word.' },
    { de: 'Dazu vier Fälle, kein Problem.', en: 'Plus four cases, no problem.' },
    { de: 'Wer hat diese Sprache erfunden?', en: 'Who invented this language?' },
  ]},
  { topic: 'humor', tone: 'funny', voice: 'Daniel', title: 'Mein erster Tag', segments: [
    { de: 'Ich sage Guten Morgen zu allen.', en: 'I say good morning to everyone.' },
    { de: 'Niemand antwortet vor dem Kaffee.', en: 'Nobody answers before coffee.' },
    { de: 'Das ist wohl deutsch.', en: 'That is probably German.' },
  ]},
  { topic: 'humor', tone: 'sarcastic', voice: 'Hannah', title: 'Steuererklärung', segments: [
    { de: 'Das Formular hat dreißig Seiten.', en: 'The form has thirty pages.' },
    { de: 'Ich verstehe kein einziges Wort.', en: 'I don\'t understand a single word.' },
    { de: 'Mein Steuerberater lacht nur.', en: 'My tax advisor just laughs.' },
  ]},
  { topic: 'humor', tone: 'funny', voice: 'Vicki', title: 'Fenster auf!', segments: [
    { de: 'Es ist kalt, aber Fenster auf.', en: 'It is cold, but window open.' },
    { de: 'Frische Luft ist heilig hier.', en: 'Fresh air is sacred here.' },
    { de: 'Ich trage drei Pullover im Büro.', en: 'I wear three sweaters in the office.' },
    { de: 'Lüften geht vor Wärme.', en: 'Airing comes before warmth.' },
  ]},
  { topic: 'humor', tone: 'funny', voice: 'Daniel', title: 'Pfand sammeln', segments: [
    { de: 'Ich bringe zwanzig Flaschen zurück.', en: 'I return twenty bottles.' },
    { de: 'Die Maschine nimmt drei nicht an.', en: 'The machine doesn\'t accept three.' },
    { de: 'Ich versuche es nochmal.', en: 'I try again.' },
    { de: 'Fünf Euro Pfand sind fünf Euro.', en: 'Five euros deposit is five euros.' },
  ]},
  { topic: 'humor', tone: 'sarcastic', voice: 'Hannah', title: 'Behördengang', segments: [
    { de: 'Bitte nehmen Sie eine Nummer.', en: 'Please take a number.' },
    { de: 'Wartezeit nur drei Stunden.', en: 'Waiting time only three hours.' },
    { de: 'Sie brauchen noch ein Formular.', en: 'You still need another form.' },
  ]},
  { topic: 'humor', tone: 'funny', voice: 'Vicki', title: 'Mülltrennung', segments: [
    { de: 'Ist das Restmüll oder Biomüll?', en: 'Is this waste or bio waste?' },
    { de: 'Plastik hat eine eigene Tonne.', en: 'Plastic has its own bin.' },
    { de: 'Papier auch, und Glas getrennt.', en: 'Paper too, and glass separated.' },
    { de: 'Ich brauche fünf Tonnen zu Hause.', en: 'I need five bins at home.' },
  ]},
  { topic: 'humor', tone: 'funny', voice: 'Daniel', title: 'Baustelle', segments: [
    { de: 'Vor meinem Haus ist eine Baustelle.', en: 'There is a construction site in front of my house.' },
    { de: 'Sie bohren seit drei Monaten.', en: 'They have been drilling for three months.' },
    { de: 'Niemand weiß was sie bauen.', en: 'Nobody knows what they are building.' },
  ]},
  // PHILOSOPHY (10)
  { topic: 'philosophy', tone: 'philosophical', voice: 'Vicki', title: 'Zeit und Sein', segments: [
    { de: 'Die Zeit wartet auf niemanden.', en: 'Time waits for nobody.' },
    { de: 'Jeder Moment ist einzigartig.', en: 'Every moment is unique.' },
    { de: 'Lebe im Jetzt.', en: 'Live in the now.' },
  ]},
  { topic: 'philosophy', tone: 'philosophical', voice: 'Daniel', title: 'Glück finden', segments: [
    { de: 'Glück ist kein Ziel sondern ein Weg.', en: 'Happiness is not a goal but a path.' },
    { de: 'Kleine Freuden zählen am meisten.', en: 'Small joys count the most.' },
    { de: 'Dankbarkeit öffnet das Herz.', en: 'Gratitude opens the heart.' },
  ]},
  { topic: 'philosophy', tone: 'serious', voice: 'Hannah', title: 'Was ist Wahrheit?', segments: [
    { de: 'Jeder sieht die Welt anders.', en: 'Everyone sees the world differently.' },
    { de: 'Meine Wahrheit ist nicht deine.', en: 'My truth is not yours.' },
    { de: 'Zuhören ist der erste Schritt.', en: 'Listening is the first step.' },
  ]},
  { topic: 'philosophy', tone: 'motivational', voice: 'Vicki', title: 'Mut haben', segments: [
    { de: 'Angst ist normal.', en: 'Fear is normal.' },
    { de: 'Mut heißt trotzdem handeln.', en: 'Courage means acting anyway.' },
    { de: 'Wachstum beginnt am Rand.', en: 'Growth begins at the edge.' },
  ]},
  { topic: 'philosophy', tone: 'casual', voice: 'Daniel', title: 'Am Fluss sitzen', segments: [
    { de: 'Ich sitze am Fluss und denke.', en: 'I sit by the river and think.' },
    { de: 'Das Wasser fließt immer weiter.', en: 'The water keeps flowing on.' },
    { de: 'Nichts bleibt wie es ist.', en: 'Nothing stays as it is.' },
    { de: 'Und das ist gut so.', en: 'And that is okay.' },
  ]},
  { topic: 'philosophy', tone: 'romantic', voice: 'Hannah', title: 'Über die Liebe', segments: [
    { de: 'Liebe fragt nicht nach Gründen.', en: 'Love does not ask for reasons.' },
    { de: 'Sie kommt wann sie will.', en: 'It comes when it wants.' },
    { de: 'Manchmal bleibt sie für immer.', en: 'Sometimes it stays forever.' },
  ]},
  { topic: 'philosophy', tone: 'dramatic', voice: 'Vicki', title: 'Entscheidungen', segments: [
    { de: 'Jede Wahl schließt eine Tür.', en: 'Every choice closes a door.' },
    { de: 'Und öffnet eine andere.', en: 'And opens another.' },
    { de: 'Wir können nicht zurück.', en: 'We cannot go back.' },
    { de: 'Nur vorwärts bleibt uns.', en: 'Only forward remains for us.' },
  ]},
  { topic: 'philosophy', tone: 'sarcastic', voice: 'Daniel', title: 'Der Sinn', segments: [
    { de: 'Alle suchen den Sinn des Lebens.', en: 'Everyone searches for the meaning of life.' },
    { de: 'Vielleicht gibt es keinen.', en: 'Maybe there is none.' },
    { de: 'Oder er liegt im Kaffee trinken.', en: 'Or it lies in drinking coffee.' },
  ]},
  { topic: 'philosophy', tone: 'philosophical', voice: 'Hannah', title: 'Stille', segments: [
    { de: 'In der Stille hören wir am meisten.', en: 'In silence we hear the most.' },
    { de: 'Worte sind manchmal zu viel.', en: 'Words are sometimes too much.' },
    { de: 'Atme und sei einfach da.', en: 'Breathe and just be there.' },
  ]},
  { topic: 'philosophy', tone: 'philosophical', voice: 'Vicki', title: 'Vergänglichkeit', segments: [
    { de: 'Alles endet irgendwann.', en: 'Everything ends eventually.' },
    { de: 'Das macht es kostbar.', en: 'That makes it precious.' },
    { de: 'Genieße was du hast.', en: 'Enjoy what you have.' },
    { de: 'Jetzt ist alles was zählt.', en: 'Now is all that counts.' },
  ]},
];

function buildItem(entry, index) {
  const id = `v2-${entry.topic}-${randomUUID().slice(0, 8)}`;
  const segments = entry.segments.map((seg, i) => {
    const words = seg.de.split(/\s+/).map((w, wi) => ({
      german: w, english: '', startTime: wi * 500, endTime: (wi + 1) * 500,
    }));
    return {
      pk: `CONTENT#${id}`, sk: `SEG#${i}`,
      segmentIndex: i, germanText: seg.de,
      englishTranslation: seg.en, words,
      startTime: i * 5000, endTime: (i + 1) * 5000,
    };
  });

  const maxScore = segments.reduce((sum, s) => sum + s.germanText.split(/\s+/).length * 10, 0);
  const contentItem = {
    pk: `CONTENT#${id}`, sk: 'META', id, title: entry.title,
    topic: entry.topic, difficulty: 'beginner',
    mediaType: 'audio-with-image', license: 'owned',
    sourceAttribution: 'AI-generated', monetizable: true,
    totalSegments: segments.length, maxScore,
    voiceId: entry.voice, tone: entry.tone,
    createdAt: new Date().toISOString(),
  };

  return { contentItem, segments };
}

function main() {
  const outDir = path.join(__dirname, '..', 'data', 'content');
  fs.mkdirSync(outDir, { recursive: true });

  let count = 0;
  for (const entry of CONTENT) {
    const data = buildItem(entry, count);
    const filepath = path.join(outDir, `${data.contentItem.id}.json`);
    fs.writeFileSync(filepath, JSON.stringify(data, null, 2));
    count++;
    console.log(`[${count}/100] ✓ ${data.contentItem.id}: "${data.contentItem.title}" (${data.contentItem.tone}, ${data.contentItem.voiceId})`);
  }
  console.log(`\n=== Done! Generated ${count} items in ${outDir} ===`);
}

main();
