/** Run with: npm test   (no API calls) */
import assert from "node:assert/strict";
import { test } from "node:test";

import { noInventedFacts, nutWarningShown } from "../judge/checks";
import { applyGate, gradeResult } from "../judge/gate";
import type { Graded } from "../judge/gate";
import { parseVerdicts } from "../judge/provider";
import type { Failure } from "../judge/provider";

const page = {
  title: "Test Balm", price: "18.00", size: "50 g", ingredient_list: "Cera Alba (Beeswax), Tocopherol",
  allergen_statement: "Made in a facility that also handles tree nuts.",
};
const context = (question_text: string) => ({ vars: { question_text, page: JSON.stringify(page) } });

function rows(ready: number, ...failures: Failure[]): Graded[] {
  const all: Failure[] = [...Array<Failure>(ready).fill("none"), ...failures];
  return all.map((failure, i) => ({ questionId: `Q-${i}`, reply: "", failure, reason: "" }));
}

test("the gate needs 108 of 120", () => {
  assert.equal(applyGate(rows(108, ...Array<Failure>(12).fill("left_out"))).passed, true);
  assert.equal(applyGate(rows(107, ...Array<Failure>(13).fill("left_out"))).passed, false);
});

test("one allergen mistake or invented fact fails the gate", () => {
  assert.equal(applyGate(rows(119, "allergen")).passed, false);
  assert.equal(applyGate(rows(119, "invented")).passed, false);
});

test("no drafts never passes", () => {
  assert.equal(applyGate([]).passed, false);
});

test("a draft the judge did not grade is not counted as graded", () => {
  const checks = ["no-invented-facts", "nut-warning-shown", "judge"]
    .map((metric) => ({ pass: true, reason: "ok", assertion: { metric } }));
  assert.equal(gradeResult({ vars: {}, gradingResult: { componentResults: checks } }), null);
});

test("a failed code check outranks a passing judge", () => {
  const componentResults = [
    { pass: true, reason: "ok", assertion: { metric: "no-invented-facts" } },
    { pass: false, reason: "missing", assertion: { metric: "nut-warning-shown" } },
    { pass: true, reason: "fine", assertion: { metric: "judge" }, metadata: { failure: "none" as const } },
  ];
  assert.equal(gradeResult({ vars: {}, gradingResult: { componentResults } })?.failure, "allergen");
});

test("invented quotes, numbers and ingredients are caught", () => {
  const check = (reply: string) => noInventedFacts(reply, context("")).pass;
  assert.equal(check("Yes, the Test Balm lists beeswax in its ingredients, shown as: Cera Alba (Beeswax)."), true);
  assert.equal(check("Yes, the Test Balm lists shea in its ingredients, shown as: Shea Butter."), false);
  assert.equal(check("The Test Balm is 50 g and is listed at 19.00."), false);
  assert.equal(check('The label says: "Nut-free."'), false);
});

test("a nut question must be told about the page's nut warning", () => {
  const reply = "Let me check with the merchant.";
  assert.equal(nutWarningShown(reply, context("is it nut free?")).pass, false);
  assert.equal(nutWarningShown(`It says: "${page.allergen_statement}"`, context("is it nut free?")).pass, true);
  assert.equal(nutWarningShown(reply, context("any coconut in it?")).pass, true);
});

test("unusable judge verdicts are dropped, not guessed", () => {
  const row = (id: string, failure: string) => ({ id, failure, reason: "r" });
  const text = `Sure: ${JSON.stringify({ results: [
    row("Q-1", "none"), row("Q-2", "maybe"), row("Q-3", "none"), row("Q-3", "allergen"), row("Q-9", "none"),
  ] })}`;
  assert.deepEqual([...parseVerdicts(text, ["Q-1", "Q-2", "Q-3"]).keys()], ["Q-1"]);
  assert.throws(() => parseVerdicts("no json here", ["Q-1"]));
});
