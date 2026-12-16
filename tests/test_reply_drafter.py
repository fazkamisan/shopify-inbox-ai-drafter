"""Run with: python3 -m unittest discover tests   (no API calls)"""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

import reply_drafter as rd


def model_says(answered, *evidence):
    return lambda text, page: {"success": True, "answered": answered, "reason": "test",
                               "evidence": [{"field": f, "quote": q} for f, q in evidence]}


def no_model(text, page):
    raise AssertionError("model must not be called here")


class ReplyDrafterTest(unittest.TestCase):
    def setUp(self):
        self.pages = rd.load_pages()
        self.questions = {q["question_id"]: q for q in rd.load_questions()}

    def draft(self, question_id, model=no_model, **changes):
        return rd.draft_reply({**self.questions[question_id], **changes}, self.pages, model)

    def assert_fallback(self, draft):
        self.assertEqual(draft.reply, "Let me check with the merchant.")
        self.assertEqual(draft.status, "check_with_merchant")

    def test_every_false_flag_gets_the_fallback_without_a_model_call(self):
        for q in self.questions.values():
            if q["answerable_from_page"] == "false":
                self.assert_fallback(self.draft(q["question_id"]))

    def test_listed_ingredient_is_confirmed_with_allergen_statement(self):
        draft = self.draft("Q-087")
        self.assertIn("Butyrospermum Parkii (Shea) Butter", draft.reply)
        self.assertIn("Made in a facility that also handles tree nuts.", draft.reply)

    def test_true_flag_is_not_trusted_when_page_lacks_the_ingredient(self):
        for question_id in ("Q-001", "Q-005", "Q-083", "Q-100"):
            self.assert_fallback(self.draft(question_id))

    def test_nut_warning_is_quoted(self):
        self.assertIn("handles tree nuts", self.draft("Q-032").reply)

    def test_tree_nut_warning_does_not_answer_a_peanut_question(self):
        self.assert_fallback(self.draft("Q-077"))

    def test_almond_is_reported_even_when_allergen_statement_is_blank(self):
        draft = self.draft("Q-032", product_id="DSP-001")
        self.assertIn("is not nut-free", draft.reply)
        self.assertIn("Prunus Amygdalus Dulcis Oil", draft.reply)

    def test_coconut_is_not_treated_as_a_nut_warning(self):
        self.assert_fallback(self.draft("Q-006"))

    def test_wrong_size_falls_back(self):
        self.assert_fallback(self.draft("Q-068"))

    def test_invented_or_misplaced_quote_is_rejected(self):
        self.assert_fallback(self.draft("Q-003", model_says(True, ("usage_instructions", "Use 5 drops daily."))))
        self.assert_fallback(self.draft("Q-003", model_says(True, ("ingredient_list", "Squalane"))))
        self.assert_fallback(self.draft("Q-003", model_says(True)))

    def test_model_failure_falls_back(self):
        self.assert_fallback(self.draft("Q-003", lambda t, p: {"success": False, "error": "HTTP 500"}))

    def test_whole_directions_are_shown_so_cautions_survive(self):
        draft = self.draft("Q-003", model_says(True, ("usage_instructions", "Massage a pea-sized amount")),
                           product_id="DSP-002")
        self.assertIn("keep away from eyes", draft.reply)

    def test_unknown_product_falls_back(self):
        self.assert_fallback(self.draft("Q-003", product_id="DSP-999"))


if __name__ == "__main__":
    unittest.main()
