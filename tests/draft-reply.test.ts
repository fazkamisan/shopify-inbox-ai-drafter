/** Run with: npm test   (no API calls) */
import assert from "node:assert/strict";
import { before, test } from "node:test";

import { draftReply } from "@/lib/drafter/draft-reply";
import { parseModelAnswer } from "@/lib/drafter/openrouter";
import { loadPages, loadQuestions } from "@/lib/drafter/store-data";
import type { AskModel, Draft, ProductPage, Question } from "@/lib/drafter/types";

let pages: Map<string, ProductPage>;
let questions: Map<string, Question>;

before(async () => {
  pages = await loadPages();
  questions = new Map((await loadQuestions()).map((q) => [q.question_id, q]));
});

const noModel: AskModel = async () => assert.fail("model must not be called here");

function modelSays(answered: boolean, ...evidence: [field: string, quote: string][]): AskModel {
  return async () => ({
    success: true, answered, reason: "test",
    evidence: evidence.map(([field, quote]) => ({ field, quote })),
  });
}

async function draft(id: string, model = noModel, changes: Partial<Question> = {}): Promise<Draft> {
  const question = questions.get(id);
  assert.ok(question, `missing ${id}`);
  return draftReply({ ...question, ...changes }, pages, model);
}

function assertFallback(result: Draft): void {
  assert.equal(result.reply, "Let me check with the merchant.");
  assert.equal(result.status, "check_with_merchant");
}

test("every false flag gets the fallback without a model call", async () => {
  const marked = [...questions.values()].filter((q) => q.answerable_from_page === "false");
  assert.equal(marked.length, 43);
  for (const question of marked) assertFallback(await draft(question.question_id));
});

test("a listed ingredient is confirmed with the allergen statement", async () => {
  const { reply } = await draft("Q-087");
  assert.ok(reply.includes("Butyrospermum Parkii (Shea) Butter"));
  assert.ok(reply.includes("Made in a facility that also handles tree nuts."));
});

test("a true flag is not trusted when the page lacks the ingredient", async () => {
  for (const id of ["Q-001", "Q-005", "Q-083", "Q-100"]) assertFallback(await draft(id));
});

test("a nut warning is quoted", async () => {
  assert.ok((await draft("Q-032")).reply.includes("handles tree nuts"));
});

test("a tree nut warning does not answer a peanut question", async () => {
  assertFallback(await draft("Q-077"));
});

test("almond is reported even when the allergen statement is blank", async () => {
  const { reply } = await draft("Q-032", noModel, { product_id: "DSP-001" });
  assert.ok(reply.includes("is not nut-free"));
  assert.ok(reply.includes("Prunus Amygdalus Dulcis Oil"));
});

test("coconut is not treated as a nut warning", async () => {
  assertFallback(await draft("Q-006"));
});

test("a size the page does not list falls back", async () => {
  assertFallback(await draft("Q-068"));
});

test("an invented, misplaced or missing quote is rejected", async () => {
  assertFallback(await draft("Q-003", modelSays(true, ["usage_instructions", "Use 5 drops daily."])));
  assertFallback(await draft("Q-003", modelSays(true, ["ingredient_list", "Squalane"])));
  assertFallback(await draft("Q-003", modelSays(true)));
});

test("an allergy question is never answered from the description", async () => {
  const quote = "a little peppermint keeps feet feeling fresh";
  assertFallback(await draft("Q-040", modelSays(true, ["description", quote])));
});

test("an allergy question can be answered from the allergen statement", async () => {
  const model = modelSays(true, ["allergen_statement", "Free from fragrance and essential oils."]);
  const { status } = await draft("Q-040", model, { product_id: "DSP-014" });
  assert.equal(status, "answered");
});

test("a model failure falls back and is marked as a failure", async () => {
  const result = await draft("Q-003", async () => ({ success: false, error: "HTTP 500" }));
  assertFallback(result);
  assert.equal(result.modelFailed, true);
});

test("whole directions are shown so cautions survive", async () => {
  const model = modelSays(true, ["usage_instructions", "Massage a pea-sized amount"]);
  const { reply } = await draft("Q-003", model, { product_id: "DSP-002" });
  assert.ok(reply.includes("keep away from eyes"));
});

test("size and price are combined from the page", async () => {
  const { reply } = await draft("Q-052", modelSays(true, ["size", "30 ml"], ["price", "36.00"]));
  assert.equal(reply, "The Vitamin C Brightening Serum is 30 ml and is listed at 36.00.");
});

test("an unknown product falls back", async () => {
  assertFallback(await draft("Q-003", noModel, { product_id: "DSP-999" }));
});

test("a badly shaped model answer is refused", () => {
  assert.throws(() => parseModelAnswer('{"answered":"yes","reason":"","evidence":[]}'));
  assert.throws(() => parseModelAnswer(undefined));
});
