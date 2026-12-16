export const PAGE_FIELDS = [
  "product_id", "title", "product_type", "price", "size", "description",
  "ingredient_list", "allergen_statement", "usage_instructions",
] as const;

/**
 * expected_answer_note is deliberately absent: it is not page content, and it
 * often contradicts the page. Shopper names are not loaded either.
 */
export const QUESTION_FIELDS = [
  "question_id", "product_id", "question_text", "question_category",
  "ingredient_mentioned", "answerable_from_page",
] as const;

/** Fields the model may quote. ingredient_list is excluded: only code makes ingredient claims. */
export const MODEL_FIELDS = [
  "size", "price", "usage_instructions", "allergen_statement", "description",
] as const;

export type ProductPage = Record<(typeof PAGE_FIELDS)[number], string>;
export type Question = Record<(typeof QUESTION_FIELDS)[number], string>;
export type ModelField = (typeof MODEL_FIELDS)[number];

/** Evidence is unverified model output, so its fields are plain strings until checked. */
export type ModelResult =
  | { success: true; answered: boolean; reason: string; evidence: { field: string; quote: string }[] }
  | { success: false; error: string };

export type AskModel = (questionText: string, page: ProductPage) => Promise<ModelResult>;

export interface Draft {
  reply: string;
  status: "answered" | "check_with_merchant";
  reason: string;
  /** Exact page text behind the reply. */
  evidence: string;
  reviewNote: string;
  /** True when the merchant reply was used only because the model call failed. */
  modelFailed: boolean;
}
