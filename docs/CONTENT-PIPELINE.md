# Content Pipeline

## Overview

Content enters the system through two paths: AI generation and external import. Both produce the same standardized format stored in DynamoDB + S3 (remote) and `data/` directory (local).

## AI Content Generation

### Flow

```
POST /content/generate
  → Bedrock (Claude): Generate German text + English translation
  → Polly: Generate audio with word-level speech marks
  → Bedrock (Titan/Stability): Generate cover image
  → Store metadata in DynamoDB (ContentItem + ContentSegments)
  → Store media in S3 (audio + image)
  → Queue sync event (SQS) for local mirror
```

### Text Generation (Bedrock Claude)
- Input: topic (`political`/`science`/`daily`) + difficulty level
- Output: German paragraphs segmented for speaking practice, with English translations
- Difficulty controls vocabulary complexity and sentence length

### Audio Generation (Amazon Polly)
- Voice: German neural voice (Vicki, de-DE)
- Output: MP3 audio per segment + word-level speech marks (timestamps)
- Speech marks provide `startTime`/`endTime` for each word

### Image Generation (Bedrock)
- Generates contextual thumbnail/cover images from content topic + title
- Used in Content Browser grid and as visual during audio-only playback
- Stored as JPEG in S3

### Planned lesson batches (`scripts/generate-lessons.py`)

New AI lessons that fill gaps in the catalogue (for example B2-C2) are made in batches.
Each batch lives in `data/lessons/<batch>/` (kept in git):

- `plan.json`: one entry per lesson: `id` (`gen-<cefr>-<slug>-<6hex>`), `title`,
  `englishTitle`, `topic` (an existing topic value), `cefr`, `difficulty`, `tone`,
  `voiceId` (Vicki, Daniel or Hannah) and a one-line `brief`.
- `lessons.json`: every META and SEG row the script wrote to DynamoDB.
- `review.json`: the CEFR self-review verdicts.

1. **Lessons:** `python3 scripts/generate-lessons.py <batch>`. Claude Haiku 4.5 writes
   6-10 sentences at exactly the plan's level, a second call proofreads them, and a
   third glosses every word in English. Polly speaks each sentence into
   `data/s3-media/content/<id>/seg-<n>.mp3`: Vicki and Daniel with the generative engine
   (no word speech marks, so word times are 0), Hannah (de-AT) with neural and word speech
   marks. META: `license: owned`, `monetizable: true`, `sourceAttribution: AI-generated`,
   `cefr`, `durationSec`, `maxScore` = sum of `germanText` lengths. Lessons already in
   `lessons.json` are skipped.
2. **Self-review:** `--review`. Claude checks each lesson against its CEFR level;
   a flagged lesson is regenerated once with the examiner's fix.
3. **Media:** `generate-media.py --all`, then `--scenes <ids>`.
4. **Levels:** `grade-cefr.py`, then `--publish`.
5. **Upload:** `scripts/sync-media.py` (run by a person).

**Dialog lessons.** A plan entry with `format: "dialog"` also has `stage` (`A1.1` or
`A1.2`; A2 and higher dialogs leave it out and use the CEFR level guide), `register` (`Sie`, `du`, `du/Sie` or `Sie→du`), `lines` (`[10, 16]`) and `cast`
(two fictional speakers, each with a `name`, a `role` and a Polly `voice`). Claude writes
one line per turn in that register; each line is one segment with a `speaker` and a
`voiceId`, spoken by that speaker's voice (Vicki for the woman, Daniel for the man). The
register is also in the title, e.g. `Im Café (Sie)`. To fix one lesson after reading it,
run `--redo <id> "<note>"`: Claude rewrites it with the note, and Polly and DynamoDB follow.

`--publish` rewrites DynamoDB from `lessons.json` only, and links covers and scenes
whose files exist. `migrate-restore.py` runs it for every batch after the speeches.

| Batch | Lessons |
|---|---|
| `b1-c2-2026-12` | 40: 4 B1, 15 B2, 15 C1, 6 C2 (work, housing, health, media, climate, money, culture, history, relationships, AI, travel problems, debate) |
| `a2-b1-2026-12-b` | 50: 22 A2, 18 B1, 10 C2 (everyday life in Germany: doctor, pharmacy, Bürgeramt, bank, phone contract, flat, neighbours, Kita and school, Pfand, train, bike, weather, holidays, sports club, office, sick note, post, restaurant, tradesmen; C2: feuilleton, cabaret, legal, science, editorial, essay, debate, literary, economics, ironic interview) |
| `a1-conversations-2026-12` | 31 dialogs, topic `conversations` ("Alltagsgespräche"), 10-16 lines each: 15 A1.1 (greetings Sie and du, names and spelling, origin and languages, age and birthday, jobs, family, hobbies, phone number, time and appointments, bakery, supermarket, market, café, flat) and 16 A1.2 (school, restaurant, doctor, pharmacy, first day at work, chores at home, the way, train station, hotel, clothes, weather, invitation, phone, post office, Bürgeramt, birthday party) |
| `fun-2026-12` | 40, topic `fun` ("Spaß & Geschichten"): 20 funny short stories, 6-10 sentences, one narrator (4 A1, 10 A2, 6 B1: mishaps with a punchline, a clever twist, animals, a small mystery) and 20 funny dialogs, 6-12 lines (4 A1, 11 A2, 5 B1: a confusing bakery order, a wrong number, a literal ticket machine, a grandma learning to text, homework logic, idioms such as *Ich verstehe nur Bahnhof*, *Tomaten auf den Augen haben* and *einen Bären aufbinden*) |

## External Content Import

### CLI Tool

```bash
cd packages/cli
npx ts-node src/commands/import-content.ts \
  --url "https://..." \
  --license personal-use-only \
  --topic political \
  --difficulty intermediate
```

### Import Flow

```
CLI: Download media (video/audio)
  → Extract audio track (if video)
  → Transcribe: Generate German transcript with timestamps
  → Bedrock: Generate English translations per segment
  → Bedrock: Generate thumbnail (or extract video frame)
  → Prompt user for license classification
  → Store in local data/ directory
  → Store in DynamoDB + S3 (if AWS configured)
```

### Source-Specific Importers

| Importer | Source | Method | License |
|----------|--------|--------|---------|
| `dw-importer.ts` | Deutsche Welle | Direct download from DW URLs | `cc-educational` |
| `bundestag-importer.ts` | Bundestag media library | Download parliamentary recordings | `public-domain` |
| `youtube-importer.ts` | YouTube | Download via yt-dlp | `personal-use-only` |

### Video Import Specifics
- Video files stored as-is (MP4) for overlay playback in frontend
- Audio track separately extracted for speech analysis pipeline
- Thumbnail auto-extracted from video frame (or AI-generated)

## Real Speeches ("Echte Reden")

Real recordings of famous Germans, cut into practice lessons. Each speech lives in
`data/speeches/<slug>/` (kept in git): `speech.json` (metadata, license,
chapter size), `text.txt` (official text), `audio.mp3` (the recording) and
`asr.json` (word timings).

1. **Word timings:** run Whisper (`small`, German, word timestamps) locally in the
   scoring image, so no audio leaves the machine for transcription:
   `docker run --rm --entrypoint python -v <dir>:/work german-trainer-scoring:latest /work/speech-asr.py <name>`.
2. **Lessons:** `python3 scripts/import-speech.py <slug>` splits the official text
   into sentences (long ones at commas and conjunctions, 5-18 words), translates
   them with Claude, aligns the official words to the Whisper words, drops
   segments that were not said as written, cuts each segment from the recording
   into `data/s3-media/content/<id>/seg-<n>.mp3`, and writes one lesson per
   chapter of about 10 segments (`<slug>-01`, `-02`, ...; topic `speeches`, with a
   `series` field holding part and parts). `lessons.json` keeps every row, and
   `--publish` rewrites DynamoDB from it.
3. **Media:** `generate-media.py --all` writes covers, then `--scenes <ids>`
   writes one image per segment. Prompts never show a real, identifiable person.
4. **Upload:** `scripts/sync-media.py` (run by a person).

All speeches use `license: personal-use-only`, `monetizable: false`.

| Slug | Speaker | Source | Text |
|---|---|---|---|
| `merkel-corona-2020` | Angela Merkel, TV address 18.03.2020 | Bundesregierung video | Official subtitles |
| `scholz-zeitenwende-2022` | Olaf Scholz, Bundestag 27.02.2022 | Bundestag Mediathek video 7534034 | Plenarprotokoll 20/19 (XML) |
| `weizsaecker-8-mai-1985` | Richard von Weizsäcker, Bundestag 08.05.1985 | ARD Audiothek, Archivradio | Bundestag Textarchiv |
| `merkel-neujahr-2021` | Angela Merkel, New Year address 31.12.2020 | Bundesregierung video | Official subtitles |
| `scholz-neujahr-2022` | Olaf Scholz, New Year address 31.12.2021 | Bundesregierung video | Official subtitles |
| `scholz-ukraine-2022` | Olaf Scholz, TV address 24.02.2022 | Bundesregierung video | Official subtitles |
| `scholz-neujahr-2024` | Olaf Scholz, New Year address 31.12.2023 | Bundesregierung video | Official subtitles |
| `scholz-magdeburg-2024` | Olaf Scholz, statement in Magdeburg 21.12.2024 | Bundesregierung video | Official subtitles |
| `merz-neujahr-2026` | Friedrich Merz, New Year address 31.12.2025 | Bundesregierung video (DGS version) | Official subtitles |
| `merkel-weihnachten-2020` | Angela Merkel, video podcast before Christmas 19.12.2020 | Bundesregierung video | Official subtitles |
| `merkel-gewalt-frauen-2020` | Angela Merkel, video podcast on violence against women 21.11.2020 | Bundesregierung video | Official subtitles |
| `merz-kabinettsklausur-2026` | Friedrich Merz, statement at the cabinet retreat 25.08.2026 | Bundesregierung video | Official subtitles |
| `merkel-weltbevoelkerung-2020` | Angela Merkel, video podcast on World Population Day 11.07.2020 | Bundesregierung video | Official subtitles |
| `merkel-familien-2021` | Angela Merkel, video podcast on families in the pandemic 30.01.2021 | Bundesregierung video (DGS page) | Official subtitles |
| `scholz-nie-wieder-2024` | Olaf Scholz, Kanzler kompakt 27.01.2024 | Bundesregierung video | Official subtitles |
| `merkel-neujahr-2020` | Angela Merkel, New Year address 31.12.2019 | Bundesregierung video (archive) | Official subtitles |
| `scholz-syrien-2024` | Olaf Scholz, Kanzler kompakt 13.12.2024 | Bundesregierung video | Official subtitles |
| `scholz-7-oktober-2024` | Olaf Scholz, Kanzler kompakt 05.10.2024 | Bundesregierung video | Official subtitles |
| `scholz-wie-geht-es-weiter-2024` | Olaf Scholz, Kanzler kompakt 15.11.2024 | Bundesregierung video | Official subtitles |
| `scholz-wiederaufbau-ukraine-2022` | Olaf Scholz, Kanzler kompakt 20.10.2022 | Bundesregierung video (DGS page) | Official subtitles |
| `merkel-nachhaltigkeit-2020` | Angela Merkel, video podcast on the UN at 75 26.09.2020 | Bundesregierung video | Official subtitles |

**Official subtitles (fast path, no Whisper).** Bundesregierung mediathek pages
(`bundesregierung.de/breg-de/mediathek/...`) carry the video as
`https://video.bundesregierung.de/.../<id>-master.mp4` and the subtitles as
`<track src="https://www.bundesregierung.de/service/conversion/srt/<id>">` (WebVTT).
`scripts/speech-subtitles.py <vtt> data/speeches/<slug>` writes `text.txt` (the
cue texts joined with spaces) and `asr.json` (each word of a cue gets a share of
the cue's time in proportion to its length + 1). `audio.mp3` is
`ffmpeg -nostdin -i <mp4> -vn -ac 1 -ar 24000 -b:a 48k`.

Finding pages: a numeric id redirects to its page, so
`https://www.bundesregierung.de/breg-de/mediathek/x-<id>` works for any id.
The subtitle id is the `<n>` in a `resource/blob/.../<n>/...-untertitel-data.txt`
search hit; the video page id is usually a few numbers away (for example
subtitles 1704094, page 1704090). Older Merkel podcasts (2020-2021) and
Scholz's "Kanzler kompakt" (2022-2024) all carry subtitles and are 2-5 minutes
long. Some `-n-master.mp4` videos are the English version: check the first cue.

## Grimm Fairy Tales ("Märchen")

Long stories from the Brüder Grimm, *Kinder- und Hausmärchen*, 7th edition 1857
(public domain), read by a Polly narrator. Each tale lives in `data/fairytales/<slug>/`
(kept in git): `tale.json` (title, English title, Wikisource page, difficulty, the
illustration `cast` and `cover` lines), `source.txt` (the 1857 text), `text.txt`
(modern spelling), `segments.json` (segments with translation and word gloss) and
`lessons.json` (every DynamoDB row).

1. **Lessons:** `python3 scripts/import-fairytale.py <slug>` fetches the page from
   German Wikisource (parse API), and Claude rewrites each paragraph in modern spelling
   (daß -> dass, Thier -> Tier, gieng -> ging). A token-by-token check keeps the 1857
   word wherever the answer is more than a spelling change. Sentences are split at
   clause boundaries into segments of 5-22 words; Claude translates and glosses them.
   The tale is cut into parts of 12-20 segments at paragraph breaks; each part is one
   lesson `grimm-<slug>-<nn>` with topic `fairytales` and a `series` field (speaker
   `Brüder Grimm`, date `1857`), so the browser shows one card per tale. Polly Vicki
   (generative) speaks every segment into `data/s3-media/content/<id>/seg-<n>.mp3`.
   META: `license: public-domain`, `monetizable: true`, `sourceAttribution` names the
   edition, the Wikisource URL and the modern spelling.
2. **Media:** `--prompts` writes one cover prompt per tale and one scene plan per part
   into `data/media-prompts.json`, all starting with the tale's fixed `cast` line
   (storybook watercolour, nothing frightening). Then
   `generate-media.py --covers <part-01 id>`, `import-fairytale.py <slug> --share-cover`
   (copies that cover to every part), `generate-media.py --covers <all part ids>` and
   `generate-media.py --scenes <all part ids>`.
3. **Levels:** `grade-cefr.py <ids>`; **upload:** `scripts/sync-media.py`.

`--publish` rewrites DynamoDB from `lessons.json` and links covers and scenes whose
files exist; `migrate-restore.py` runs it for every tale.

| Slug | Tale (Wikisource page) |
|---|---|
| `haensel-und-gretel` | Hänsel und Grethel (1857) |
| `rotkaeppchen` | Rothkäppchen (1857) |
| `aschenputtel` | Aschenputtel (1857) |
| `schneewittchen` | Sneewittchen (1857) |
| `rumpelstilzchen` | Rumpelstilzchen (1857) |
| `frau-holle` | Frau Holle (1857) |
| `bremer-stadtmusikanten` | Die Bremer Stadtmusikanten (1857) |
| `froschkoenig` | Der Froschkönig oder der eiserne Heinrich (1857) |
| `dornroeschen` | Dornröschen (1857) |
| `rapunzel` | Rapunzel (1857) |
| `tapferes-schneiderlein` | Das tapfere Schneiderlein (1857) |
| `wolf-und-sieben-geisslein` | Der Wolf und die sieben jungen Geislein (1857) |

## Licensing Model

Defined in `data/config/licensing.json`:

| License Type | Description | Monetizable |
|-------------|-------------|:-----------:|
| `owned` | AI-generated or user-created content | ✅ |
| `cc-educational` | Creative Commons for educational use | ❌ |
| `public-domain` | Public domain (e.g., Bundestag) | ✅ |
| `personal-use-only` | Third-party (YouTube, etc.) — NOT redistributable | ❌ |

Content items carry a `license` field and `monetizable` boolean. The frontend displays licensing badges.

## Content JSON Schema

Each content item is stored as `data/content/{contentId}.json`:

```json
{
  "id": "sample-political-001",
  "title": "Bundestagsrede zur Klimapolitik",
  "topic": "political",
  "difficulty": "intermediate",
  "mediaType": "audio-with-image",
  "mediaUrl": "content/media/sample-political-001.mp3",
  "coverImageUrl": "content/media/sample-political-001.jpg",
  "license": "owned",
  "sourceAttribution": "AI-generated",
  "monetizable": true,
  "totalSegments": 3,
  "maxScore": 150,
  "createdAt": "2026-01-01T00:00:00.000Z",
  "segments": [
    {
      "segmentIndex": 0,
      "germanText": "Der Bundestag hat heute beschlossen",
      "englishTranslation": "The parliament decided today",
      "startTime": 0,
      "endTime": 3500,
      "words": [
        { "german": "Der", "english": "The", "startTime": 0, "endTime": 300 },
        { "german": "Bundestag", "english": "parliament", "startTime": 300, "endTime": 1200 }
      ]
    }
  ]
}
```

## Media File Formats

| Type | Format | Storage |
|------|--------|---------|
| Source audio | MP3 | `data/content/media/{id}.mp3` |
| Source video | MP4 | `data/content/media/{id}.mp4` |
| Cover image | JPEG/PNG | `data/content/media/{id}.jpg` |
| Segment audio | MP3 | `data/content/media/{id}/seg-{n}.mp3` |
| TTS cache | MP3 | `data/tts-cache/{hash}.mp3` |
| Recordings | WebM | `data/recordings/{sessionId}/seg-{n}.webm` |

All binary media files are tracked by Git LFS (see `.gitattributes`).

## Local Content Serving (No AWS)

In local dev mode (`VITE_API_MODE=local`), the mock API serves content directly from `data/content/*.json`:
- Content list/detail endpoints read JSON files from disk
- Media URLs resolve to local file paths served by Vite's static file server
- No network calls to AWS — fully offline capable
- Sample content files (`sample-daily-001.json`, `sample-political-001.json`) included for development

To add new local content, create a JSON file matching the schema above in `data/content/` with corresponding media files in `data/content/media/`.
