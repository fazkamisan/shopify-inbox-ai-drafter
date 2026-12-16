/**
 * npm run draft                          draft every question -> output/drafts.csv
 * npm run draft -- Q-087 Q-001 Q-009     show these, write nothing
 */
import { existsSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";

import { draftReply } from "@/lib/drafter/draft-reply";
import { askOpenRouter } from "@/lib/drafter/openrouter";
import { loadPages, loadQuestions } from "@/lib/drafter/store-data";

const OUTPUT_PATH = path.join(process.cwd(), "output", "drafts.csv");

async function writeCsv(rows: Record<string, string>[]): Promise<void> {
  const cell = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);
  const lines = [Object.keys(rows[0] ?? {}), ...rows.map((row) => Object.values(row))];
  const text = "﻿" + lines.map((line) => line.map(cell).join(",") + "\r\n").join("");
  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  // Write to a temp file first so a crash can't leave a half-written CSV.
  await writeFile(`${OUTPUT_PATH}.tmp`, text, "utf8");
  await rename(`${OUTPUT_PATH}.tmp`, OUTPUT_PATH);
}

async function main(): Promise<void> {
  if (existsSync(".env")) process.loadEnvFile(".env");
  if (!process.env.OPENROUTER_API_KEY) throw new Error("OPENROUTER_API_KEY is missing. Add it to .env");

  const [pages, allQuestions] = await Promise.all([loadPages(), loadQuestions()]);
  const ids = process.argv.slice(2).map((id) => id.toUpperCase());
  const questions = ids.length === 0 ? allQuestions : ids.map((id) => {
    const question = allQuestions.find((q) => q.question_id === id);
    if (!question) throw new Error(`No question with id ${id}`);
    return question;
  });

  const rows: Record<string, string>[] = [];
  let answeredCount = 0;
  let failedCount = 0;
  for (const question of questions) {
    const draft = await draftReply(question, pages, askOpenRouter);
    if (draft.status === "answered") answeredCount += 1;
    if (draft.modelFailed) failedCount += 1;
    rows.push({
      question_id: question.question_id,
      product_id: question.product_id,
      product_title: pages.get(question.product_id)?.title ?? "",
      question_text: question.question_text,
      answerable_from_page: question.answerable_from_page,
      draft_reply: draft.reply,
      status: draft.status,
      reason: draft.reason,
      page_evidence: draft.evidence,
      review_note: draft.reviewNote,
    });
  }

  if (ids.length > 0) {
    for (const row of rows) {
      console.log(Object.entries(row).map(([name, value]) => `${name}: ${value}`).join("\n") + "\n");
    }
  } else {
    await writeCsv(rows);
    console.log(`${rows.length} drafts: ${answeredCount} answered, `
      + `${rows.length - answeredCount} to check with the merchant`);
    console.log(`Saved to ${OUTPUT_PATH}`);
  }
  if (failedCount > 0) {
    console.error(`WARNING: ${failedCount} question(s) fell back because the model call failed. Run again.`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
