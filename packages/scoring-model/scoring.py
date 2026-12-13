"""
Pronunciation scoring.

Each word is scored from its sounds (phonemes.py): wav2vec2 hears the sounds,
espeak-ng gives the expected sounds, and an alignment marks each sound
ok / close / wrong / missing. Whisper only supplies the transcript and the
"you said" word, aligned to the expected words with difflib.
"""

import difflib
import os
import re
import subprocess

import torch
import whisper

import phonemes

torch.set_num_threads(len(os.sched_getaffinity(0)) or 4)

WHISPER_MODEL_SIZE = os.environ.get("WHISPER_MODEL", "tiny")
WHISPER_DOWNLOAD_ROOT = os.environ.get("WHISPER_DOWNLOAD_ROOT")
_model = None


def get_model():
    global _model
    if _model is None:
        _model = whisper.load_model(WHISPER_MODEL_SIZE, download_root=WHISPER_DOWNLOAD_ROOT)
        phonemes.load_models()
    return _model


def normalize_word(word: str) -> str:
    return re.sub(r"[^\wäöüß]", "", word.lower())


def align_spoken_words(expected_words: list, spoken_words: list) -> list:
    """For each expected word, the Whisper word aligned to it ('' when none)."""
    a = [normalize_word(w) for w in expected_words]
    b = [normalize_word(w) for w in spoken_words]
    result = [""] * len(expected_words)
    matcher = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal" or (tag == "replace" and i2 - i1 == j2 - j1):
            for k in range(i2 - i1):
                result[i1 + k] = spoken_words[j1 + k]
        elif tag == "replace":
            for k in range(i2 - i1):
                if j1 + k < j2:
                    result[i1 + k] = spoken_words[j1 + k]
    return result


def to_wav(audio_path: str) -> str:
    if audio_path.endswith(".wav"):
        return audio_path
    wav_path = audio_path.rsplit(".", 1)[0] + ".wav"
    subprocess.run(
        ["ffmpeg", "-y", "-i", audio_path, "-ar", "16000", "-ac", "1", wav_path],
        capture_output=True, check=True,
    )
    return wav_path


def score_pronunciation(audio_path: str, expected_text: str, language: str = "de") -> dict:
    wav_path = to_wav(audio_path)
    try:
        audio = whisper.load_audio(wav_path)
        result = get_model().transcribe(
            audio,
            language=language,
            word_timestamps=True,
            temperature=0.0,
            condition_on_previous_text=False,
            fp16=False,
        )
        transcribed_text = result.get("text", "").strip()
        whisper_words = [w for seg in result.get("segments", []) for w in seg.get("words", [])]
        spoken = align_spoken_words(expected_text.split(), [w.get("word", "").strip() for w in whisper_words])

        sounds = phonemes.score_audio(audio, expected_text)
        for word, spoken_word in zip(sounds["words"], spoken):
            word["spoken"] = spoken_word

        words = sounds["words"]
        overall = phonemes.sentence_score(words, sounds["completeness"])
        return {
            "transcribedText": transcribed_text,
            "heardIpa": sounds["heardIpa"],
            "completeness": sounds["completeness"],
            "overallScore": round(overall, 3),
            "words": words,
            "scorer": "phoneme-v1",
        }
    finally:
        if wav_path != audio_path and os.path.exists(wav_path):
            os.unlink(wav_path)
