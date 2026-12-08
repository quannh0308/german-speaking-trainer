"""
Pronunciation scoring using OpenAI Whisper with word-level timestamps.
Uses Whisper's built-in word_timestamps for alignment (no MFA/CTranslate2 needed).
"""

import os
import subprocess
import torch
import whisper

torch.set_num_threads(os.cpu_count() or 4)

WHISPER_MODEL_SIZE = os.environ.get("WHISPER_MODEL", "tiny")
WHISPER_DOWNLOAD_ROOT = os.environ.get("WHISPER_DOWNLOAD_ROOT")
_model = None


def get_model():
    global _model
    if _model is None:
        _model = whisper.load_model(WHISPER_MODEL_SIZE, download_root=WHISPER_DOWNLOAD_ROOT)
    return _model


def score_pronunciation(audio_path: str, expected_text: str, language: str = "de") -> dict:
    """
    Score pronunciation using Whisper word timestamps + probability.
    
    Whisper provides per-word probability which correlates with pronunciation clarity.
    """
    # Convert to wav 16kHz if needed
    wav_path = audio_path
    if not audio_path.endswith(".wav"):
        wav_path = audio_path.rsplit(".", 1)[0] + ".wav"
        subprocess.run(
            ["ffmpeg", "-y", "-i", audio_path, "-ar", "16000", "-ac", "1", wav_path],
            capture_output=True, check=True
        )

    # Transcribe with word timestamps
    model = get_model()
    result = model.transcribe(
        wav_path,
        language=language,
        word_timestamps=True,
        temperature=0.0,
        condition_on_previous_text=False,
        fp16=False,
    )

    transcribed_text = result.get("text", "").strip()
    expected_words = expected_text.split()

    # Collect all words with their probabilities
    whisper_words = []
    for seg in result.get("segments", []):
        for w in seg.get("words", []):
            whisper_words.append(w)

    # Score each expected word
    word_scores = []
    for i, expected_word in enumerate(expected_words):
        if i < len(whisper_words):
            ww = whisper_words[i]
            spoken = ww.get("word", "").strip()
            prob = ww.get("probability", 0.5)
            start = ww.get("start", 0)
            end = ww.get("end", 0)

            # Score based on: word match + Whisper probability (pronunciation confidence)
            expected_clean = expected_word.lower().strip(".,!?;:")
            spoken_clean = spoken.lower().strip(".,!?;:")

            if expected_clean == spoken_clean:
                # Correct word — probability reflects pronunciation quality
                word_score = prob
            elif len(expected_clean) > 2 and spoken_clean.startswith(expected_clean[:3]):
                # Partial match
                word_score = prob * 0.7
            else:
                # Wrong word
                word_score = prob * 0.2

            word_scores.append({
                "word": expected_word,
                "wordScore": round(word_score, 2),
                "spoken": spoken,
                "start": start,
                "end": end,
                "phonemes": [],
            })
        else:
            word_scores.append({
                "word": expected_word,
                "wordScore": 0.0,
                "spoken": "",
                "start": 0,
                "end": 0,
                "phonemes": [],
            })

    overall = sum(w["wordScore"] for w in word_scores) / max(len(word_scores), 1)

    # Clean up
    if wav_path != audio_path and os.path.exists(wav_path):
        os.unlink(wav_path)

    return {
        "transcribedText": transcribed_text,
        "overallScore": round(overall, 2),
        "words": word_scores,
    }
