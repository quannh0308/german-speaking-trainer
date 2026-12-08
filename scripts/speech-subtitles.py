#!/usr/bin/env python3
"""
Turn an official subtitle file (WebVTT or SRT) into text.txt and asr.json for
scripts/import-speech.py. Each word of a cue gets a share of the cue time in
proportion to its length + 1.

  python3 scripts/speech-subtitles.py <subtitles.vtt> data/speeches/<slug>
"""
import json, re, sys
src, out_dir = sys.argv[1], sys.argv[2]
def t(s):
    s = s.replace(",", ".")
    p = s.split(":")
    return int(p[0]) * 3600 + int(p[1]) * 60 + float(p[2]) if len(p) == 3 else int(p[0]) * 60 + float(p[1])
cues, text_parts, words = [], [], []
blocks = re.split(r"\n\s*\n", open(src, encoding="utf-8-sig").read().replace("\r", ""))
for b in blocks:
    lines = [l.strip() for l in b.strip().split("\n") if l.strip()]
    for k, l in enumerate(lines):
        if "-->" in l:
            a, z = [x.strip().split(" ")[0] for x in l.split("-->")]
            txt = " ".join(lines[k + 1:])
            txt = re.sub(r"<[^>]+>", "", txt)
            txt = re.sub(r"\s+", " ", txt).strip()
            if txt:
                cues.append((t(a), t(z), txt))
            break
for s, e, txt in cues:
    ws = txt.split(" ")
    total = sum(len(w) + 1 for w in ws)
    cur = s
    for w in ws:
        d = (e - s) * (len(w) + 1) / total
        words.append({"w": w, "s": round(cur, 3), "e": round(cur + d, 3)})
        cur += d
    text_parts.append(txt)
json.dump({"source": "official subtitles, word times interpolated within each cue", "words": words},
          open(f"{out_dir}/asr.json", "w"), ensure_ascii=False)
open(f"{out_dir}/text.txt", "w").write(" ".join(text_parts) + "\n")
print(len(cues), "cues", len(words), "words")
