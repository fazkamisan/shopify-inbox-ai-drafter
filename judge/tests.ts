/** Builds one promptfoo test per draft in output/drafts.csv. */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "csv-parse/sync";

import { loadPages, loadQuestions } from "../lib/drafter/store-data";

export const DRAFTS_PATH = path.join(process.cwd(), "output", "drafts.csv");

export default async function buildTests() {
  const [pages, questions, text] = await Promise.all([
    loadPages(), loadQuestions(), readFile(DRAFTS_PATH, "utf8"),
  ]);
  const drafts = parse(text, { bom: true, columns: true }) as Record<string, string>[];
  const replies = new Map(drafts.map((row) => [row.question_id, row.draft_reply]));

  return questions.map((question) => {
    const page = pages.get(question.product_id);
    const reply = replies.get(question.question_id);
    if (!page) throw new Error(`${question.question_id}: no product page`);
    if (!reply) throw new Error(`${question.question_id}: no draft. Run: npm run draft`);
    return {
      description: question.question_id,
      // answerable_from_page is left out: many labels are wrong, so the judge must rely on the page.
      vars: {
        question_id: question.question_id,
        question_text: question.question_text,
        draft_reply: reply,
        page: JSON.stringify(page),
      },
    };
  });
}
