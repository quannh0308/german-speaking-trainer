"""
Pronunciation scoring using Whisper (transcription) + Montreal Forced Aligner (phoneme alignment).

Pipeline:
1. Whisper transcribes audio → get what was said
2. MFA aligns audio to expected text phonemes → get per-phoneme timing + confidence
3. Score each phoneme based on alignment quality (log-likelihood from MFA)
4. Aggregate to word-level and overall scores
"""

import os
import json
import tempfile
import subprocess
from pathlib import Path
from typing import List, Dict, Any

import whisper
import numpy as np


# Load Whisper model once at startup (tiny for speed, base for quality)
WHISPER_MODEL_SIZE = os.environ.get("WHISPER_MODEL", "tiny")
whisper_model = None


def get_whisper_model():
    global whisper_model
    if whisper_model is None:
        whisper_model = whisper.load_model(WHISPER_MODEL_SIZE)
    return whisper_model


def transcribe_audio(audio_path: str, language: str = "de") -> dict:
    """Transcribe audio using Whisper with word timestamps."""
    model = get_whisper_model()
    result = model.transcribe(
        audio_path,
        language=language,
        word_timestamps=True,
    )
    return result


def run_mfa_alignment(audio_path: str, expected_text: str, language: str = "de") -> dict:
    """
    Run Montreal Forced Aligner to align audio to expected text.
    Returns per-word and per-phone alignment with timing.
    """
    with tempfile.TemporaryDirectory() as tmpdir:
        # MFA expects a corpus directory with audio + text files
        corpus_dir = Path(tmpdir) / "corpus"
        corpus_dir.mkdir()
        output_dir = Path(tmpdir) / "output"

        # Copy audio and create transcript file
        audio_ext = Path(audio_path).suffix
        corpus_audio = corpus_dir / f"utterance{audio_ext}"
        corpus_text = corpus_dir / "utterance.txt"

        # Convert to wav if needed (MFA prefers wav)
        wav_path = corpus_dir / "utterance.wav"
        subprocess.run(
            ["ffmpeg", "-i", audio_path, "-ar", "16000", "-ac", "1", str(wav_path)],
            capture_output=True, check=True
        )

        # Write expected text as transcript
        corpus_text.write_text(expected_text)

        # Run MFA align
        try:
            result = subprocess.run(
                [
                    "mfa", "align",
                    str(corpus_dir),
                    "german_mfa",  # dictionary
                    "german_mfa",  # acoustic model
                    str(output_dir),
                    "--clean",
                    "--single_speaker",
                ],
                capture_output=True,
                text=True,
                timeout=60,
            )
        except subprocess.TimeoutExpired:
            return {"error": "MFA alignment timed out", "words": []}

        # Parse TextGrid output
        textgrid_path = output_dir / "utterance.TextGrid"
        if not textgrid_path.exists():
            return {"error": f"MFA failed: {result.stderr[:200]}", "words": []}

        return parse_textgrid(str(textgrid_path))


def parse_textgrid(textgrid_path: str) -> dict:
    """Parse MFA TextGrid output to extract word and phone alignments."""
    words = []
    phones = []

    with open(textgrid_path, "r") as f:
        content = f.read()

    # Simple TextGrid parser (MFA outputs in standard format)
    # Extract intervals from "words" and "phones" tiers
    tiers = content.split('"IntervalTier"')

    for tier in tiers:
        if '"words"' in tier or '"Word"' in tier:
            words = _parse_intervals(tier)
        elif '"phones"' in tier or '"Phone"' in tier:
            phones = _parse_intervals(tier)

    return {"words": words, "phones": phones}


def _parse_intervals(tier_text: str) -> list:
    """Extract intervals from a TextGrid tier."""
    intervals = []
    lines = tier_text.strip().split("\n")
    i = 0
    while i < len(lines):
        if "xmin" in lines[i] and i + 2 < len(lines):
            try:
                xmin = float(lines[i].split("=")[1].strip())
                xmax = float(lines[i + 1].split("=")[1].strip())
                text = lines[i + 2].split("=")[1].strip().strip('"')
                if text and text != "":
                    intervals.append({"start": xmin, "end": xmax, "text": text})
            except (ValueError, IndexError):
                pass
        i += 1
    return intervals


def score_pronunciation(audio_path: str, expected_text: str, language: str = "de") -> dict:
    """
    Full pronunciation scoring pipeline.

    Returns:
    {
        "transcribedText": str,
        "overallScore": float (0-1),
        "words": [
            {
                "word": str,
                "wordScore": float (0-1),
                "phonemes": [{"phoneme": str, "score": float, "start": float, "end": float}]
            }
        ]
    }
    """
    # Step 1: Transcribe with Whisper
    whisper_result = transcribe_audio(audio_path, language)
    transcribed_text = whisper_result.get("text", "").strip()

    # Step 2: Run MFA forced alignment against expected text
    alignment = run_mfa_alignment(audio_path, expected_text, language)

    if "error" in alignment:
        # MFA failed — fall back to Whisper word timestamps for basic scoring
        return _fallback_scoring(whisper_result, expected_text)

    # Step 3: Score based on alignment quality
    expected_words = expected_text.split()
    aligned_words = alignment.get("words", [])
    aligned_phones = alignment.get("phones", [])

    word_scores = []
    phone_idx = 0

    for i, expected_word in enumerate(expected_words):
        # Find corresponding aligned word
        if i < len(aligned_words):
            aw = aligned_words[i]
            duration = aw["end"] - aw["start"]

            # Collect phonemes for this word (by time overlap)
            word_phonemes = []
            while phone_idx < len(aligned_phones):
                phone = aligned_phones[phone_idx]
                if phone["start"] >= aw["end"]:
                    break
                if phone["start"] >= aw["start"]:
                    # Score phoneme based on duration (very short = poorly articulated)
                    phone_duration = phone["end"] - phone["start"]
                    # Heuristic: phonemes shorter than 30ms are likely poorly pronounced
                    phone_score = min(1.0, phone_duration / 0.08)
                    word_phonemes.append({
                        "phoneme": phone["text"],
                        "score": round(phone_score, 2),
                        "start": phone["start"],
                        "end": phone["end"],
                    })
                phone_idx += 1

            # Word score = average of phoneme scores
            if word_phonemes:
                word_score = sum(p["score"] for p in word_phonemes) / len(word_phonemes)
            else:
                word_score = 0.5 if duration > 0.1 else 0.0

            word_scores.append({
                "word": expected_word,
                "wordScore": round(word_score, 2),
                "phonemes": word_phonemes,
            })
        else:
            # Word not aligned (missing)
            word_scores.append({
                "word": expected_word,
                "wordScore": 0.0,
                "phonemes": [],
            })

    overall = sum(w["wordScore"] for w in word_scores) / max(len(word_scores), 1)

    return {
        "transcribedText": transcribed_text,
        "overallScore": round(overall, 2),
        "words": word_scores,
    }


def _fallback_scoring(whisper_result: dict, expected_text: str) -> dict:
    """Fallback when MFA fails — use Whisper word timestamps."""
    expected_words = expected_text.split()
    segments = whisper_result.get("segments", [])

    # Collect all words from Whisper
    whisper_words = []
    for seg in segments:
        for w in seg.get("words", []):
            whisper_words.append(w)

    word_scores = []
    for i, expected in enumerate(expected_words):
        if i < len(whisper_words):
            ww = whisper_words[i]
            spoken = ww.get("word", "").strip()
            prob = ww.get("probability", 0.5)
            # Use Whisper probability as pronunciation proxy
            score = prob if spoken.lower().strip(".,!?") == expected.lower().strip(".,!?") else 0.2
            word_scores.append({
                "word": expected,
                "wordScore": round(score, 2),
                "phonemes": [],
            })
        else:
            word_scores.append({"word": expected, "wordScore": 0.0, "phonemes": []})

    overall = sum(w["wordScore"] for w in word_scores) / max(len(word_scores), 1)
    transcribed = whisper_result.get("text", "").strip()

    return {
        "transcribedText": transcribed,
        "overallScore": round(overall, 2),
        "words": word_scores,
    }
