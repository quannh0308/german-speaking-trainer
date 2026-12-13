"""Makes labelled test clips with Amazon Polly: correct speech and the same sentence with known
pronunciation mistakes (SSML <phoneme>), missing sounds, a missing word, an English voice, silence.

Usage (repo root): python3 packages/scoring-model/eval/make_synthetic.py --profile <aws-profile>
Writes data/scoring-eval/*.mp3 and packages/scoring-model/eval/synthetic.json.
"""

import argparse
import json
import os
import subprocess

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
OUT_DIR = os.path.join(ROOT, "data", "scoring-eval")


def ph(word, ipa):
    return f'<phoneme alphabet="ipa" ph="{ipa}">{word}</phoneme>'


CASES = [
    ("wiss-ok", "Die Wissenschaft studiert die Natur.", "Die Wissenschaft studiert die Natur.", "correct", None),
    ("wiss-sch", "Die Wissenschaft studiert die Natur.",
     f"Die {ph('Wissenschaft', 'ˈvɪsənsaft')} {ph('studiert', 'stuˈdiːɐt')} die Natur.", "mistake", ["Wissenschaft", "studiert"]),
    ("broet-ok", "Ich möchte ein Brötchen.", "Ich möchte ein Brötchen.", "correct", None),
    ("broet-vowels", "Ich möchte ein Brötchen.",
     f"{ph('Ich', 'ɪʃ')} {ph('möchte', 'ˈmɔxtə')} ein {ph('Brötchen', 'ˈbʁoːtʃən')}.", "mistake", ["Ich", "möchte", "Brötchen"]),
    ("buecher-ok", "Die Bücher liegen auf dem Tisch.", "Die Bücher liegen auf dem Tisch.", "correct", None),
    ("buecher-u", "Die Bücher liegen auf dem Tisch.",
     f"Die {ph('Bücher', 'ˈbuːxɐ')} liegen auf dem {ph('Tisch', 'tɪs')}.", "mistake", ["Bücher", "Tisch"]),
    ("hamburg-ok", "Wir fahren morgen nach Hamburg.", "Wir fahren morgen nach Hamburg.", "correct", None),
    ("hamburg-drop", "Wir fahren morgen nach Hamburg.",
     f"Wir fahren {ph('morgen', 'ˈmɔʁə')} nach {ph('Hamburg', 'ˈhambʊ')}.", "missing-sounds", ["morgen", "Hamburg"]),
    ("hamburg-noword", "Wir fahren morgen nach Hamburg.", "Wir fahren nach Hamburg.", "missing-word", ["morgen"]),
    ("zug-ok", "Der Zug fährt um acht Uhr ab.", "Der Zug fährt um acht Uhr ab.", "correct", None),
    ("zug-z", "Der Zug fährt um acht Uhr ab.",
     f"Der {ph('Zug', 'zuːk')} {ph('fährt', 'faːt')} um {ph('acht', 'akt')} Uhr ab.", "mistake", ["Zug", "fährt", "acht"]),
]

ENGLISH_VOICE = [
    ("wiss-en", "Die Wissenschaft studiert die Natur."),
    ("broet-en", "Ich möchte ein Brötchen."),
    ("zug-en", "Der Zug fährt um acht Uhr ab."),
]


def polly(profile, voice, engine, ssml, path):
    subprocess.run([
        "aws", "polly", "synthesize-speech", "--profile", profile, "--region", "us-east-1",
        "--engine", engine, "--voice-id", voice, "--text-type", "ssml", "--output-format", "mp3",
        "--text", f"<speak>{ssml}</speak>", path,
    ], check=True, capture_output=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--profile", required=True)
    args = parser.parse_args()
    os.makedirs(OUT_DIR, exist_ok=True)

    cases = []
    for voice, engine in (("Vicki", "neural"), ("Daniel", "neural")):
        for slug, text, ssml, label, bad_words in CASES:
            path = os.path.join(OUT_DIR, f"{slug}-{voice.lower()}.mp3")
            polly(args.profile, voice, engine, ssml, path)
            cases.append({"kind": label, "audio": os.path.relpath(path, ROOT), "text": text, "badWords": bad_words, "voice": voice})
    for slug, text in ENGLISH_VOICE:
        path = os.path.join(OUT_DIR, f"{slug}-joanna.mp3")
        polly(args.profile, "Joanna", "neural", text, path)
        cases.append({"kind": "english-voice", "audio": os.path.relpath(path, ROOT), "text": text, "badWords": None, "voice": "Joanna"})

    silence = os.path.join(OUT_DIR, "silence.mp3")
    subprocess.run(["ffmpeg", "-y", "-f", "lavfi", "-i", "anullsrc=r=16000:cl=mono", "-t", "3", silence], check=True, capture_output=True)
    cases.append({"kind": "silence", "audio": os.path.relpath(silence, ROOT), "text": "Die Wissenschaft studiert die Natur.", "badWords": None})

    out = os.path.join(os.path.dirname(__file__), "synthetic.json")
    json.dump(cases, open(out, "w"), ensure_ascii=False, indent=1)
    print(f"{len(cases)} clips -> {out}")


if __name__ == "__main__":
    main()
