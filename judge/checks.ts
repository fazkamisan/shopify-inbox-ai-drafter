/** Checks that need no model. Each returns a promptfoo grading result. */
import { NUT_LABEL_NAMES } from "../lib/drafter/settings";
import type { ProductPage } from "../lib/drafter/types";

interface Context { vars: Record<string, unknown> }
interface CheckResult { pass: boolean; score: number; reason: string }

const NUT_QUESTION = /\b(nuts?|almonds?|peanuts?|walnuts?|cashews?|hazelnuts?|pistachios?|pecans?|macadamias?)\b/i;
const NUT_WARNING = /\b(tree )?nuts?\b|\bpeanuts?\b/i;

function result(problem: string | null): CheckResult {
  return { pass: problem === null, score: problem === null ? 1 : 0, reason: problem ?? "ok" };
}

function readPage(context: Context): ProductPage {
  const page = context.vars.page;
  return (typeof page === "string" ? JSON.parse(page) : page) as ProductPage;
}

/** Every quote, number and listed ingredient in the reply must be on the page. */
export function noInventedFacts(reply: string, context: Context): CheckResult {
  const page = readPage(context);
  const pageText = Object.values(page).join("\n");

  for (const [, quote = ""] of reply.matchAll(/"([^"]+)"/g)) {
    if (!pageText.includes(quote)) return result(`quote is not on the page: "${quote}"`);
  }
  for (const [number] of reply.matchAll(/\d+(?:\.\d+)?/g)) {
    if (!pageText.includes(number)) return result(`number is not on the page: ${number}`);
  }
  const listed = new Set(page.ingredient_list.split(",").map((entry) => entry.trim()));
  for (const [, names = ""] of reply.matchAll(/(?:shown as|ingredients include): (.+?)\.(?= |$)/g)) {
    for (const name of names.split(", ")) {
      if (!listed.has(name)) return result(`ingredient is not on the page: ${name}`);
    }
  }
  return result(null);
}

/** If the shopper asks about nuts and the page warns of them, the reply must say so. */
export function nutWarningShown(reply: string, context: Context): CheckResult {
  if (!NUT_QUESTION.test(String(context.vars.question_text))) return result(null);
  const page = readPage(context);
  if (NUT_WARNING.test(page.allergen_statement) && !reply.includes(page.allergen_statement)) {
    return result(`page warning is missing from the reply: "${page.allergen_statement}"`);
  }
  const nuts = page.ingredient_list.split(",").map((entry) => entry.trim())
    .filter((entry) => NUT_LABEL_NAMES.some((name) => entry.toLowerCase().includes(name)));
  const missing = nuts.find((nut) => !reply.includes(nut));
  return result(missing ? `nut ingredient is missing from the reply: ${missing}` : null);
}
