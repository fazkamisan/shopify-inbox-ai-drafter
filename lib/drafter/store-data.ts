/** Loads the two Shopify CSV exports from the project folder. Server only. */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "csv-parse/sync";

import { PAGE_FIELDS, QUESTION_FIELDS } from "./types";
import type { ProductPage, Question } from "./types";

const PAGES_PREFIX = "Shopify Dev Store Product Pages";
const QUESTIONS_PREFIX = "Shopify Inbox Shopper Questions";

async function loadCsv<Field extends string>(
  prefix: string, fields: readonly Field[], idField: Field,
): Promise<Record<Field, string>[]> {
  const folder = process.cwd();
  const matches = (await readdir(/* turbopackIgnore: true */ folder)).filter((n) => n.startsWith(prefix) && n.endsWith(".csv"));
  const fileName = matches[0];
  if (!fileName || matches.length > 1) {
    throw new Error(`Expected one file named "${prefix}….csv", found ${matches.length}`);
  }

  const text = await readFile(path.join(/* turbopackIgnore: true */ folder, fileName), "utf8");
  const [header = [], ...records] = parse(text, { bom: true, skip_empty_lines: true }) as string[][];
  const missing = fields.filter((field) => !header.includes(field));
  if (missing.length > 0) throw new Error(`${fileName} is missing columns: ${missing.join(", ")}`);

  const rows = records.map((record) => Object.fromEntries(
    fields.map((field) => [field, (record[header.indexOf(field)] ?? "").trim()]),
  ) as Record<Field, string>);
  if (new Set(rows.map((row) => row[idField])).size !== rows.length) {
    throw new Error(`${fileName} has duplicate ${idField} values`);
  }
  return rows;
}

/** Product pages keyed by product_id. */
export async function loadPages(): Promise<Map<string, ProductPage>> {
  const pages = await loadCsv(PAGES_PREFIX, PAGE_FIELDS, "product_id");
  return new Map(pages.map((page) => [page.product_id, page]));
}

/** Shopper questions, without shopper names or expected-answer notes. */
export async function loadQuestions(): Promise<Question[]> {
  return loadCsv(QUESTIONS_PREFIX, QUESTION_FIELDS, "question_id");
}
