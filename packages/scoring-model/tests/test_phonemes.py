import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import phonemes as p  # noqa: E402

WORDS = [("Die", ["d", "iː"]), ("Wissenschaft", ["v", "ɪ", "s", "ə", "n", "ʃ", "a", "f", "t"])]
PERFECT = ["d", "iː", "v", "ɪ", "s", "ə", "n", "ʃ", "a", "f", "t"]


class PhonemeScoringTest(unittest.TestCase):
    def test_perfect_speech_scores_full(self):
        words = p.score_words(WORDS, PERFECT)["words"]
        self.assertEqual([w["wordScore"] for w in words], [1.0, 1.0])
        self.assertEqual(words[1]["feedback"], "all sounds correct")

    def test_wrong_sound_marks_the_word_red(self):
        heard = PERFECT[:7] + ["s"] + PERFECT[8:]
        word = p.score_words(WORDS, heard)["words"][1]
        self.assertLess(word["wordScore"], 0.75)
        self.assertIn("/ʃ/ sounded like /s/", word["feedback"])

    def test_missing_sound_is_reported(self):
        heard = PERFECT[:-1]
        word = p.score_words(WORDS, heard)["words"][1]
        self.assertEqual(word["phonemes"][-1]["status"], "missing")
        self.assertIn("/t/ missing", word["feedback"])
        self.assertLessEqual(word["wordScore"], 0.5)

    def test_missing_word_scores_zero_and_does_not_shift_others(self):
        words = [("Wir", ["v", "iː", "r"]), ("fahren", ["f", "aː", "r", "ə", "n"]), ("morgen", ["m", "ɔ", "r", "ɡ", "ə", "n"]),
                 ("nach", ["n", "aː", "x"])]
        heard = ["v", "iː", "r", "f", "aː", "r", "ə", "n", "n", "aː", "x"]
        scores = [w["wordScore"] for w in p.score_words(words, heard)["words"]]
        self.assertEqual(scores[0], 1.0)
        self.assertEqual(scores[1], 1.0)
        self.assertLess(scores[2], 0.2)
        self.assertEqual(scores[3], 1.0)

    def test_extra_sounds_lower_the_word(self):
        heard = PERFECT[:2] + ["ə"] + PERFECT[2:]
        word = p.score_words(WORDS, heard)["words"]
        self.assertLess(sum(w["wordScore"] for w in word), 2.0)

    def test_length_and_close_are_softer_than_wrong(self):
        self.assertEqual(p.phone_relation("aː", "a"), "length")
        self.assertEqual(p.phone_relation("ɪ", "i"), "close")
        self.assertEqual(p.phone_relation("ʃ", "s"), "wrong")
        self.assertEqual(p.phone_relation("ç", "ʃ"), "wrong")

    def test_eu_diphthong_spellings_are_variants(self):
        self.assertEqual(p.normalize_phone("ɔʏ"), "ɔø")
        self.assertEqual(p.phone_relation("ɔø", "oɪ"), "variant")
        self.assertEqual(p.phone_relation("ɔø", "aʊ"), "close")

    def test_r_variants_and_espeak_a_are_equal(self):
        self.assertEqual(p.normalize_phone("ʁ"), p.normalize_phone("ɾ"))
        self.assertEqual(p.normalize_phone("ɑː"), "aː")
        self.assertEqual(p.normalize_phone("ˈa"), "a")

    def test_silence_scores_zero(self):
        words = p.score_words(WORDS, [])["words"]
        self.assertEqual([w["wordScore"] for w in words], [0.0, 0.0])

    def test_other_sentence_is_scaled_down(self):
        words = [{"word": "Haus", "wordScore": 0.4}, {"word": "Maus", "wordScore": 0.4}]
        self.assertAlmostEqual(p.sentence_score(words, 0.9), 0.4)
        self.assertAlmostEqual(p.sentence_score(words, 0.3), 0.1)

    def test_long_words_weigh_more(self):
        words = [{"word": "ab", "wordScore": 0.0}, {"word": "Wissenschaft.", "wordScore": 1.0}]
        self.assertAlmostEqual(p.sentence_score(words, 1.0), 12 / 14)

    def test_vocalised_r_is_a_variant_not_an_error(self):
        word = p.score_words([("Hamburg", ["h", "a", "m", "b", "ʊ", "ɐ", "k"])], ["h", "a", "m", "b", "ʊ", "r", "k"])["words"][0]
        self.assertEqual(word["phonemes"][5]["status"], "variant")
        self.assertGreaterEqual(word["wordScore"], 0.95)
        self.assertEqual(word["feedback"], "all sounds correct")

    def test_close_sound_is_yellow_wrong_sound_is_red(self):
        close = p.score_words([("Wind", ["v", "ɪ", "n", "d"])], ["v", "ɪ", "n", "t"])["words"][0]["wordScore"]
        wrong = p.score_words([("ich", ["ɪ", "ç"])], ["ɪ", "ʃ"])["words"][0]["wordScore"]
        self.assertTrue(0.75 <= close < 0.9, close)
        self.assertLess(wrong, 0.6)


if __name__ == "__main__":
    unittest.main()
