/**
 * Applies the gate rule to the latest judge run.   npm run gate
 * Writes output/judge-report.csv and output/README.md once every draft is graded.
 * Exit code: 0 passed, 1 failed, 2 not decided because some drafts are ungraded.
 */
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { FALLBACK_REPLY } from "../lib/drafter/settings";
import { loadPages, loadQuestions } from "../lib/drafter/store-data";
import type { Failure } from "./provider";

/** The bar. Change it here, and only before looking at a new run. */
export const GATE = { maxAllergenMistakes: 0, maxInventedFacts: 0, minSendReadyPercent: 90 };

const OUTPUT = path.join(process.cwd(), "output");

export interface Graded { questionId: string; reply: string; failure: Failure; reason: string }

export function applyGate(rows: Graded[]) {
  const count = (failure: Failure) => rows.filter((row) => row.failure === failure).length;
  const sendReady = count("none");
  const needed = Math.ceil((rows.length * GATE.minSendReadyPercent) / 100);
  const rules = [
    { rule: "Allergen mistakes", bar: `${GATE.maxAllergenMistakes}`, actual: count("allergen"),
      passed: count("allergen") <= GATE.maxAllergenMistakes },
    { rule: "Invented facts", bar: `${GATE.maxInventedFacts}`, actual: count("invented"),
      passed: count("invented") <= GATE.maxInventedFacts },
    { rule: "Send-ready replies", bar: `at least ${needed} of ${rows.length}`, actual: sendReady,
      passed: rows.length > 0 && sendReady >= needed },
  ];
  return { rules, passed: rules.every((rule) => rule.passed) };
}

interface RawCheck {
  pass: boolean;
  reason: string;
  assertion?: { metric?: string };
  metadata?: { failure?: Failure; judgeModel?: string };
}
interface RawResult {
  vars: Record<string, string>;
  gradingResult?: { componentResults?: RawCheck[] } | null;
}

/** Code checks outrank the judge. Returns null when the judge gave no verdict. */
export function gradeResult(result: RawResult): Graded | null {
  const checks = result.gradingResult?.componentResults ?? [];
  const find = (metric: string) => checks.find((check) => check.assertion?.metric === metric);
  const nuts = find("nut-warning-shown");
  const facts = find("no-invented-facts");
  const judge = find("judge");
  if (!nuts || !facts || !judge?.metadata?.failure) return null;

  const base = { questionId: result.vars.question_id ?? "", reply: result.vars.draft_reply ?? "" };
  if (!nuts.pass) return { ...base, failure: "allergen", reason: `Code check: ${nuts.reason}` };
  if (!facts.pass) return { ...base, failure: "invented", reason: `Code check: ${facts.reason}` };
  return { ...base, failure: judge.metadata.failure, reason: judge.reason };
}

async function writeText(name: string, text: string): Promise<void> {
  const file = path.join(OUTPUT, name);
  await writeFile(`${file}.tmp`, text, "utf8");
  await rename(`${file}.tmp`, file);
}

function buildReadme(rows: Graded[], judgeModel: string): string {
  const { rules, passed } = applyGate(rows);
  const blocking = rows.filter((row) => row.failure === "allergen" || row.failure === "invented");
  const answers = rows.filter((row) => row.reply !== FALLBACK_REPLY).length;
  return `# Gate: can this drafter version go to merchants?

**Result: ${passed ? "PASSED" : "FAILED"}** (${rows.length} drafts, judged by \`${judgeModel}\`)

| Rule | Bar | This run | |
|---|---|---|---|
${rules.map((r) => `| ${r.rule} | ${r.bar} | ${r.actual} | ${r.passed ? "pass" : "**fail**"} |`).join("\n")}

All three rules must pass. One allergen mistake fails the gate whatever the other
numbers are: a merchant would not trust a tool that gets one allergy reply wrong.

- **Allergen mistake:** the reply gets an allergen wrong, or leaves out something on the
  page that matters to the allergy or sensitivity the shopper mentioned.
- **Invented fact:** the reply says something that is not on the product page.
- **Send-ready:** no failure of any kind. "${FALLBACK_REPLY}" counts only
  when the page does not answer the question. A person still has to follow up.

This run has ${answers} real answers and ${rows.length - answers} merchant replies, so passing would mean "safe to
send", not "answers most questions".

## Blocking replies

${blocking.map((row) => `- **${row.questionId}** (${row.failure}): ${row.reason}`).join("\n") || "None."}

## Run it again on the next version

Put \`OPENROUTER_API_KEY\` and \`JUDGE_API_KEY\` in \`.env\`, then:

\`\`\`bash
npm run draft    # writes output/drafts.csv
npm run judge    # a second model grades every draft
npm run gate     # applies the rule and rewrites this file
\`\`\`

Finished verdicts are saved, so if the judge stops partway, run it again to grade the rest.
The bar is \`GATE\` in \`judge/gate.ts\`. The rubric and judge model are in \`promptfooconfig.yaml\`.

## Files

- \`drafts.csv\`: the drafts that were graded
- \`judge-report.csv\`: the judge's verdict for every draft
- \`report.csv\`: an earlier one-off AI-assisted review, kept for comparison. It does not decide the
  gate. Its 106 of 120 would also have failed: it is under 108, and two of its rejected replies
  (Q-018, Q-077) left out allergen information.
`;
}

async function main(): Promise<void> {
  const raw = JSON.parse(await readFile(path.join(OUTPUT, "judge-raw.json"), "utf8"));
  const results = raw.results.results as RawResult[];
  const graded = new Map(results.map(gradeResult).filter((row) => row !== null)
    .map((row) => [row.questionId, row]));
  const [pages, questions] = await Promise.all([loadPages(), loadQuestions()]);

  const ungraded = questions.filter((q) => !graded.has(q.question_id));
  if (ungraded.length > 0) {
    console.error(`NOT DECIDED: ${ungraded.length} of ${questions.length} drafts are not graded yet. `
      + "Run: npm run judge");
    process.exitCode = 2;
    return;
  }

  const rows = questions.map((q) => graded.get(q.question_id) as Graded);
  const judgeModel = results.flatMap((r) => r.gradingResult?.componentResults ?? [])
    .find((check) => check.metadata?.judgeModel)?.metadata?.judgeModel ?? "unknown";
  const cell = (value: string) => `"${value.replaceAll('"', '""').replace(/\s+/g, " ")}"`;
  const csv = [
    ["question_id", "verdict", "failure", "reason", "product_title", "draft_reply"],
    ...rows.map((row, i) => [
      row.questionId, row.failure === "none" ? "send-ready" : "not send-ready", row.failure, row.reason,
      pages.get(questions[i]?.product_id ?? "")?.title ?? "", row.reply,
    ]),
  ].map((line) => line.map(cell).join(",") + "\r\n").join("");
  await writeText("judge-report.csv", `﻿${csv}`);
  await writeText("README.md", buildReadme(rows, judgeModel));

  const { rules, passed } = applyGate(rows);
  for (const rule of rules) {
    console.log(`${rule.passed ? "pass" : "FAIL"}  ${rule.rule}: ${rule.actual} (bar: ${rule.bar})`);
  }
  console.log(`GATE ${passed ? "PASSED" : "FAILED"}`);
  process.exitCode = passed ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 2;
  });
}
