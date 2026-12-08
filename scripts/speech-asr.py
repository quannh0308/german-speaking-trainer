import json
import sys

import torch
import whisper

torch.set_num_threads(10)
name = sys.argv[1]
model = whisper.load_model("small", download_root="/work/models")
result = model.transcribe(f"/work/{name}.wav", language="de", word_timestamps=True,
                          condition_on_previous_text=False, verbose=False)
words = [{"w": w["word"].strip(), "s": round(w["start"], 3), "e": round(w["end"], 3)}
         for seg in result["segments"] for w in seg.get("words", [])]
json.dump({"text": result["text"], "words": words}, open(f"/work/{name}.asr.json", "w"),
          ensure_ascii=False)
print(name, len(words))
