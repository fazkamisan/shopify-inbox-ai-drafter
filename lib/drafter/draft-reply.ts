/**
 * Drafts a reply using only the linked product page.
 *
 *  1. question.product_id picks ONE page. No other page is consulted.
 *  2. answerable_from_page must be true, AND the page itself must back the answer.
 *  3. Ingredients and nuts are checked by code. For everything else a model may
 *     point at a passage, but code confirms the passage is really on the page.
 *  4. Replies are fixed wording plus page text. The model never writes a reply.
 *  5. Anything else gets FALLBACK_REPLY.
 *
 * No file, network or Next.js imports here, so it can run and be tested anywhere.
 */
import {
  FALLBACK_REPLY, LABEL_NAMES, NUT_LABEL_NAMES, PEANUT_LABEL_NAMES, PRODUCT_WORDS,
} from "./settings";
import { MODEL_FIELDS } from "./types";
import type { AskModel, Draft, ModelField, ProductPage, Question } from "./types";

const NUT_PATTERN =
  /\b(nuts?|almonds?|peanuts?|walnuts?|cashews?|hazelnuts?|pistachios?|pecans?|macadamias?)\b/i;
const PEANUT_PATTERN = /\bpeanuts?\b/i;
const ALLERGY_PATTERN = /allerg|react|intoleran|sensitiv|hives/i;
const SIZE_PATTERN = /(\d+(?:\.\d+)?)\s*(ml|g)\b/gi;

function fallback(reason: string, modelFailed = false): Draft {
  return {
    reply: FALLBACK_REPLY, status: "check_with_merchant", reason,
    evidence: "", reviewNote: "", modelFailed,
  };
}

function answered(reply: string, reason: string, evidence: string): Draft {
  return { reply, status: "answered", reason, evidence, reviewNote: "", modelFailed: false };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Returns the page's own ingredient entries that contain any of the names. */
function findIngredients(page: ProductPage, labelNames: readonly string[]): string[] {
  const patterns = labelNames.map(
    (name) => new RegExp(`(?<![a-z])${escapeRegExp(name.toLowerCase())}(?![a-z])`),
  );
  return page.ingredient_list
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => patterns.some((pattern) => pattern.test(entry.toLowerCase())));
}

function allergenSentence(page: ProductPage): string {
  return page.allergen_statement ? ` Its allergen statement says: "${page.allergen_statement}"` : "";
}

/** Flags things a person should look at before sending. Never changes the reply. */
function reviewNote(question: Question, page: ProductPage): string {
  const notes: string[] = [];
  const text = question.question_text.toLowerCase();
  const match = PRODUCT_WORDS.find(([word]) => new RegExp(`\\b${escapeRegExp(word)}\\b`).test(text));
  if (match && match[1] !== page.product_type) {
    notes.push(`shopper says "${match[0]}" but the linked page is a ${page.product_type}`);
  }
  if (text.split("?").length > 2 || /\balso\b/.test(text)) {
    notes.push("may ask more than one thing; check every part is covered");
  }
  return notes.join("; ");
}

/** Answers only when the named ingredient is listed. Absence is not proof. */
function draftIngredient(question: Question, page: ProductPage): Draft | null {
  const name = question.ingredient_mentioned;
  const found = findIngredients(page, LABEL_NAMES.get(name.toLowerCase()) ?? [name]);
  if (found.length === 0) return null;

  const listed = found.join(", ");
  let reply = `Yes, the ${page.title} lists ${name} in its ingredients, shown as: ${listed}.`;
  let evidence = `ingredient_list: ${listed}`;
  const allergyRelated =
    question.question_category === "allergen" || ALLERGY_PATTERN.test(question.question_text);
  if (allergyRelated && page.allergen_statement) {
    reply += allergenSentence(page);
    evidence += ` | allergen_statement: ${page.allergen_statement}`;
  }
  return answered(reply, "named ingredient is on the page", evidence);
}

/** Reports nut ingredients or a nut warning. Never states that a product is nut-free. */
function draftNuts(question: Question, page: ProductPage): Draft {
  const askedPeanut = PEANUT_PATTERN.test(question.question_text);
  const found = findIngredients(page, askedPeanut ? PEANUT_LABEL_NAMES : NUT_LABEL_NAMES);
  if (found.length > 0) {
    const listed = found.join(", ");
    return answered(
      `The ${page.title} is not nut-free. Its ingredients include: ${listed}.${allergenSentence(page)}`,
      "nut ingredient is on the page",
      `ingredient_list: ${listed}`,
    );
  }
  if ((askedPeanut ? PEANUT_PATTERN : NUT_PATTERN).test(page.allergen_statement)) {
    return answered(
      `I can't tell you the ${page.title} is nut-free.${allergenSentence(page)}`,
      "allergen statement mentions nuts",
      `allergen_statement: ${page.allergen_statement}`,
    );
  }
  return fallback(`page says nothing about ${askedPeanut ? "peanuts" : "nuts"}`);
}

function isModelField(field: string): field is ModelField {
  return (MODEL_FIELDS as readonly string[]).includes(field);
}

/** Lets the model point at page text, then verifies it and builds the reply in code. */
async function draftFromModel(question: Question, page: ProductPage, askModel: AskModel): Promise<Draft> {
  const sizeKey = (match: RegExpMatchArray) => `${match[1]} ${match[2]?.toLowerCase()}`;
  const pageSizes = new Set([...page.size.matchAll(SIZE_PATTERN)].map(sizeKey));
  for (const match of question.question_text.matchAll(SIZE_PATTERN)) {
    if (!pageSizes.has(sizeKey(match))) {
      return fallback(`shopper asks about ${match[1]}${match[2]}; page size is ${page.size}`);
    }
  }

  const result = await askModel(question.question_text, page);
  if (!result.success) return fallback(`MODEL ERROR: ${result.error}`, true);
  if (!result.answered) return fallback(`page does not answer it: ${result.reason}`);
  if (result.evidence.length === 0) return fallback("model gave no evidence");

  const fields = new Set<ModelField>();
  for (const { field, quote } of result.evidence) {
    const trimmed = quote.trim();
    if (!isModelField(field) || !trimmed || !page[field].includes(trimmed)) {
      return fallback("model quote is not on the page; rejected");
    }
    fields.add(field);
  }

  // Marketing copy or directions can't settle an allergy question; only the allergen statement can.
  const onlyAllergenStatement = [...fields].every((field) => field === "allergen_statement");
  if (question.question_category === "allergen" && !onlyAllergenStatement) {
    return fallback("allergy question, and the allergen statement does not settle it");
  }

  // Show whole fields, not the model's clipping, so a caution is never cut off.
  const sentences: string[] = [];
  if (fields.has("size") && fields.has("price")) {
    sentences.push(`The ${page.title} is ${page.size} and is listed at ${page.price}.`);
  } else if (fields.has("size")) {
    sentences.push(`The ${page.title} size is listed as ${page.size}.`);
  } else if (fields.has("price")) {
    sentences.push(`The ${page.title} is listed at ${page.price}.`);
  }
  const quotedFields = [
    ["usage_instructions", "directions say"],
    ["allergen_statement", "allergen statement says"],
    ["description", "product page says"],
  ] as const;
  for (const [field, label] of quotedFields) {
    if (fields.has(field)) sentences.push(`The ${page.title} ${label}: "${page[field]}"`);
  }
  return answered(
    sentences.join(" "),
    "page text answers it",
    [...fields].map((field) => `${field}: ${page[field]}`).join(" | "),
  );
}

/** Drafts one reply from the single page linked by product_id. */
export async function draftReply(
  question: Question,
  pages: ReadonlyMap<string, ProductPage>,
  askModel: AskModel,
): Promise<Draft> {
  const page = pages.get(question.product_id);
  if (!page) return fallback("no page for this product_id");
  if (question.answerable_from_page.toLowerCase() !== "true") {
    return fallback("marked not answerable from page");
  }

  const ingredient = question.ingredient_mentioned;
  let draft = ingredient ? draftIngredient(question, page) : null;
  if (!draft && NUT_PATTERN.test(question.question_text)) draft = draftNuts(question, page);
  if (!draft && ingredient) {
    draft = fallback(`${ingredient} is not listed, and a missing ingredient is not proof it is absent`);
  }
  draft ??= await draftFromModel(question, page, askModel);

  return draft.status === "answered" ? { ...draft, reviewNote: reviewNote(question, page) } : draft;
}
