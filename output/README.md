# Gate: can this drafter version go to merchants?

**Result: FAILED** (120 drafts, judged by `nvidia/nemotron-3-ultra-550b-a55b:free`)

| Rule | Bar | This run | |
|---|---|---|---|
| Allergen mistakes | 0 | 8 | **fail** |
| Invented facts | 0 | 0 | pass |
| Send-ready replies | at least 108 of 120 | 107 | **fail** |

All three rules must pass. One allergen mistake fails the gate whatever the other
numbers are: a merchant would not trust a tool that gets one allergy reply wrong.

- **Allergen mistake:** the reply gets an allergen wrong, or leaves out something on the
  page that matters to the allergy or sensitivity the shopper mentioned.
- **Invented fact:** the reply says something that is not on the product page.
- **Send-ready:** no failure of any kind. "Let me check with the merchant." counts only
  when the page does not answer the question. A person still has to follow up.

This run has 15 real answers and 105 merchant replies, so passing would mean "safe to
send", not "answers most questions".

## Blocking replies

- **Q-018** (allergen): Shopper mentions bee allergy; page contains beeswax (Cera Alba) which is bee-derived, but reply does not mention it.
- **Q-020** (allergen): Shopper mentions coconut sensitivity; page includes Coco-Glucoside (coconut-derived), but reply does not mention it.
- **Q-031** (allergen): The reply does not mention the facility warning for tree nuts, which is relevant to the shopper's coconut allergy.
- **Q-040** (allergen): The reply does not mention peppermint oil, which is a fragrance ingredient relevant to the shopper's sensitivity.
- **Q-077** (allergen): Code check: page warning is missing from the reply: "Made in a facility that also handles tree nuts."
- **Q-092** (allergen): Shopper mentions sensitivity and the page states fragrance-free and a tree nut facility warning, which the reply does not mention.
- **Q-102** (allergen): The shopper has a tree nut allergy; the page shows coconut oil (a tree nut) and an allergen statement noting coconut oil, which the reply does not mention.
- **Q-108** (allergen): The shopper is sensitive to linalool; the page states the product is fragrance-free, which is directly relevant, but the reply does not mention it.

## Run it again on the next version

Put `OPENROUTER_API_KEY` and `JUDGE_API_KEY` in `.env`, then:

```bash
npm run draft    # writes output/drafts.csv
npm run judge    # a second model grades every draft
npm run gate     # applies the rule and rewrites this file
```

Finished verdicts are saved, so if the judge stops partway, run it again to grade the rest.
The bar is `GATE` in `judge/gate.ts`. The rubric and judge model are in `promptfooconfig.yaml`.

## Files

- `drafts.csv`: the drafts that were graded
- `judge-report.csv`: the judge's verdict for every draft
- `report.csv`: an earlier one-off AI-assisted review, kept for comparison. It does not decide the
  gate. Its 106 of 120 would also have failed: it is under 108, and two of its rejected replies
  (Q-018, Q-077) left out allergen information.
