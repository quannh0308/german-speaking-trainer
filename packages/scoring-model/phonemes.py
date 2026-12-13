"""Sound-level (phoneme) pronunciation scoring.

Expected sounds come from espeak-ng (via phonemizer), heard sounds from a
wav2vec2 model trained to output espeak phonemes. The two sequences are
aligned with a weighted edit distance, so each expected sound is marked
ok / variant / length / close / wrong / missing, and extra sounds count against the word.
"""

import os
import re
import unicodedata

PHONEME_MODEL = os.environ.get("PHONEME_MODEL", "facebook/wav2vec2-xlsr-53-espeak-cv-ft")

SCORE_OK = 1.0
SCORE_VARIANT = 0.95
SCORE_LENGTH = 0.9
SCORE_CLOSE = 0.7
SCORE_WRONG = 0.1
SCORE_MISSING = 0.0
INSERT_WEIGHT = 0.5
WORST_FLOOR = 0.5
COMPLETENESS_GATE = 0.6

COST_CLOSE = 0.4
COST_LENGTH = 0.3
COST_SUB = 1.0
COST_GAP = 1.0
COST_GAP_EXTEND = 0.95
BOUNDARY_NUDGE = 0.02

EQUIVALENT = {"ɔʏ": "ɔø", "ɑ": "a", "ʁ": "r", "ʀ": "r", "ɾ": "r", "ɜ": "ɐ", "g": "ɡ"}

VARIANT_GROUPS = [
    {"r", "ɐ"},
    {"ɔø", "ɔɪ", "oɪ"},
]

CLOSE_GROUPS = [
    {"r", "ɹ"},
    {"e", "ɛ", "ə"},
    {"ə", "ɐ"},
    {"i", "ɪ"},
    {"u", "ʊ"},
    {"o", "ɔ"},
    {"y", "ʏ"},
    {"ø", "œ"},
    {"œ", "ɛ"},
    {"a", "ɐ"},
    {"x", "χ"},
    {"pf", "f"},
    {"ts", "s"},
    {"aɪ", "ae"},
    {"aʊ", "ao"},
    {"ɔø", "aʊ"},
    {"d", "t"},
    {"b", "p"},
    {"ɡ", "k"},
    {"z", "s"},
    {"v", "f"},
]

STRIP_MARKS = "ˈˌ‿̯̩͡"

_phonemizer = None
_model = None
_feature_extractor = None
_tokenizer = None


def normalize_phone(phone: str) -> str:
    phone = unicodedata.normalize("NFC", phone)
    for mark in STRIP_MARKS:
        phone = phone.replace(mark, "")
    for raw, canonical in EQUIVALENT.items():
        phone = phone.replace(raw, canonical)
    return phone


def base_phone(phone: str) -> str:
    return phone.replace("ː", "")


def phone_relation(expected: str, heard: str) -> str:
    if expected == heard:
        return "ok"
    if base_phone(expected) == base_phone(heard):
        return "length"
    e, h = base_phone(expected), base_phone(heard)
    for relation, groups in (("variant", VARIANT_GROUPS), ("close", CLOSE_GROUPS)):
        if any(e in group and h in group for group in groups):
            return relation
    return "wrong"


RELATION_SCORE = {"ok": SCORE_OK, "variant": SCORE_VARIANT, "length": SCORE_LENGTH, "close": SCORE_CLOSE}
RELATION_COST = {"ok": 0.0, "variant": COST_LENGTH, "length": COST_LENGTH, "close": COST_CLOSE}


def substitution_cost(expected: str, heard: str) -> float:
    return RELATION_COST.get(phone_relation(expected, heard), COST_SUB)


def align(expected: list, heard: list, word_starts=frozenset()) -> list:
    """Weighted alignment with cheaper runs of missing sounds (Gotoh), so a skipped word stays
    one block; runs that start and end on word boundaries win ties.
    Returns (expected_index | None, heard_index | None) pairs."""
    inf = float("inf")
    n, m = len(expected), len(heard)
    states = ("sub", "del", "ins")
    cost = {s: [[inf] * (m + 1) for _ in range(n + 1)] for s in states}
    back = {s: [[None] * (m + 1) for _ in range(n + 1)] for s in states}
    cost["sub"][0][0] = 0.0
    for i in range(1, n + 1):
        cost["del"][i][0] = COST_GAP + (i - 1) * COST_GAP_EXTEND
        back["del"][i][0] = "del" if i > 1 else "sub"
    for j in range(1, m + 1):
        cost["ins"][0][j] = j * COST_GAP
        back["ins"][0][j] = "ins" if j > 1 else "sub"

    def best(i, j, step):
        return min(((cost[s][i][j] + step(s), s) for s in states), key=lambda o: o[0])

    for i in range(1, n + 1):
        for j in range(1, m + 1):
            sub = substitution_cost(expected[i - 1], heard[j - 1])
            cost["sub"][i][j], back["sub"][i][j] = best(i - 1, j - 1, lambda s: sub)
            at_start = (i - 1) in word_starts
            cost["del"][i][j], back["del"][i][j] = best(
                i - 1, j,
                lambda s: COST_GAP_EXTEND + (BOUNDARY_NUDGE if at_start else 0.0) if s == "del"
                else COST_GAP + (0.0 if at_start else BOUNDARY_NUDGE),
            )
            cost["ins"][i][j], back["ins"][i][j] = best(i, j - 1, lambda s: COST_GAP)

    state = min(states, key=lambda s: cost[s][n][m])
    pairs = []
    i, j = n, m
    while i > 0 or j > 0:
        previous = back[state][i][j]
        if state == "sub":
            pairs.append((i - 1, j - 1))
            i, j = i - 1, j - 1
        elif state == "del":
            pairs.append((i - 1, None))
            i -= 1
        else:
            pairs.append((None, j - 1))
            j -= 1
        state = previous
    pairs.reverse()
    return pairs


def score_words(expected_words: list, heard: list) -> dict:
    """Scores each expected word from its sounds. expected_words: [(word, [phones])]; heard: [phones]."""
    flat, owner = [], []
    for w_index, (_, phones) in enumerate(expected_words):
        for phone in phones:
            flat.append(phone)
            owner.append(w_index)

    word_starts = frozenset(i for i in range(len(flat)) if i == 0 or owner[i] != owner[i - 1])
    pairs = align(flat, heard, word_starts)
    per_phone = [None] * len(flat)
    inserted = [0] * len(expected_words)
    heard_by_word = [[] for _ in expected_words]
    last_word = 0
    for e_idx, h_idx in pairs:
        if e_idx is None:
            inserted[last_word] += 1
            heard_by_word[last_word].append(heard[h_idx])
            continue
        last_word = owner[e_idx]
        expected_phone = flat[e_idx]
        if h_idx is None:
            per_phone[e_idx] = {"phoneme": expected_phone, "status": "missing", "heard": "", "score": SCORE_MISSING}
            continue
        heard_phone = heard[h_idx]
        heard_by_word[last_word].append(heard_phone)
        relation = phone_relation(expected_phone, heard_phone)
        per_phone[e_idx] = {"phoneme": expected_phone, "status": relation, "heard": heard_phone,
                            "score": RELATION_SCORE.get(relation, SCORE_WRONG)}

    words = []
    cursor = 0
    for w_index, (word, phones) in enumerate(expected_words):
        entries = per_phone[cursor:cursor + len(phones)]
        cursor += len(phones)
        if entries:
            denominator = len(entries) + INSERT_WEIGHT * inserted[w_index]
            mean = sum(e["score"] for e in entries) / denominator
            worst = min(e["score"] for e in entries)
            word_score = min(mean, WORST_FLOOR + (1 - WORST_FLOOR) * worst)
        else:
            word_score = 0.0
        words.append({
            "word": word,
            "wordScore": round(word_score, 3),
            "expectedIpa": "".join(phones),
            "heardIpa": "".join(heard_by_word[w_index]),
            "extraSounds": inserted[w_index],
            "phonemes": entries,
            "feedback": describe(entries, inserted[w_index]),
        })
    recognised = sum(e["status"] in RELATION_SCORE for e in per_phone)
    return {"words": words, "completeness": round(recognised / max(len(per_phone), 1), 3)}


def sentence_score(words: list, completeness: float) -> float:
    """Word scores weighted by word length, scaled down when under half the sounds were recognised
    (another sentence, noise)."""
    weights = [max(len(clean_word(w["word"])), 1) for w in words]
    mean = sum(w["wordScore"] * k for w, k in zip(words, weights)) / max(sum(weights), 1)
    if completeness < COMPLETENESS_GATE:
        mean *= (completeness / COMPLETENESS_GATE) ** 2
    return mean


def describe(entries: list, inserted: int) -> str:
    notes = []
    for e in entries:
        if e["status"] == "missing":
            notes.append(f"/{e['phoneme']}/ missing")
        elif e["status"] == "wrong":
            notes.append(f"/{e['phoneme']}/ sounded like /{e['heard']}/")
        elif e["status"] == "length":
            notes.append(f"/{e['phoneme']}/ too short or too long")
        elif e["status"] == "close":
            notes.append(f"/{e['phoneme']}/ close (/{e['heard']}/)")
    if inserted:
        notes.append(f"{inserted} extra sound{'s' if inserted > 1 else ''}")
    if not notes:
        return "all sounds correct"
    return "; ".join(notes[:4])


def clean_word(word: str) -> str:
    return re.sub(r"[^\wäöüÄÖÜß'-]", "", word)


def _load():
    global _phonemizer, _model, _feature_extractor, _tokenizer
    if _model is not None:
        return
    import torch
    from phonemizer.backend import EspeakBackend
    from transformers import AutoTokenizer, Wav2Vec2FeatureExtractor, Wav2Vec2ForCTC

    _phonemizer = EspeakBackend("de", preserve_punctuation=False, with_stress=False, language_switch="remove-flags")
    _feature_extractor = Wav2Vec2FeatureExtractor.from_pretrained(PHONEME_MODEL)
    _tokenizer = AutoTokenizer.from_pretrained(PHONEME_MODEL)
    _model = Wav2Vec2ForCTC.from_pretrained(PHONEME_MODEL)
    _model.eval()
    torch.set_grad_enabled(False)


def load_models():
    _load()


def _vocab():
    return _tokenizer.get_vocab()


def split_to_vocab(phone: str, vocab: dict) -> list:
    if phone in vocab:
        return [phone]
    pieces, i = [], 0
    while i < len(phone):
        for size in (3, 2, 1):
            chunk = phone[i:i + size]
            if len(chunk) == size and chunk in vocab:
                pieces.append(chunk)
                i += size
                break
        else:
            pieces.append(phone[i])
            i += 1
    return pieces


def expected_phones(words: list) -> list:
    """Returns [(word, [phones])] for the display words of a sentence."""
    from phonemizer.separator import Separator

    _load()
    vocab = _vocab()
    cleaned = [clean_word(w) or w for w in words]
    ipa = _phonemizer.phonemize(cleaned, separator=Separator(phone=" ", word="", syllable=""), strip=True)
    result = []
    for word, word_ipa in zip(words, ipa):
        phones = []
        for raw in word_ipa.split():
            phone = normalize_phone(raw)
            if phone:
                phones.extend(split_to_vocab(phone, vocab) or [phone])
        result.append((word, phones))
    return result


def recognize(audio) -> list:
    """audio: 16 kHz float32 numpy array. Returns the heard phones (greedy CTC decoding)."""
    import torch

    _load()
    inputs = _feature_extractor(audio, sampling_rate=16000, return_tensors="pt")
    ids = torch.argmax(_model(inputs.input_values).logits[0], dim=-1).tolist()
    blank = _tokenizer.pad_token_id
    specials = set(_tokenizer.all_special_ids)
    heard, previous = [], None
    for token_id in ids:
        if token_id != previous and token_id != blank and token_id not in specials:
            token = normalize_phone(_tokenizer.convert_ids_to_tokens(token_id))
            if token and token != "|":
                heard.append(token)
        previous = token_id
    return heard


def score_audio(audio, expected_text: str) -> dict:
    words = [w for w in expected_text.split() if w]
    heard = recognize(audio)
    result = score_words(expected_phones(words), heard)
    result["heardIpa"] = " ".join(heard)
    return result
