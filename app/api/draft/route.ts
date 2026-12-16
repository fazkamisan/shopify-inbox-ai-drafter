import { NextResponse } from "next/server";

import { draftReply } from "@/lib/drafter/draft-reply";
import { askOpenRouter } from "@/lib/drafter/openrouter";
import { loadPages, loadQuestions } from "@/lib/drafter/store-data";

/** POST { "questionId": "Q-087" } -> a Draft. Only ids from the CSV are accepted. */
export async function POST(request: Request): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const questionId = typeof body === "object" && body !== null && "questionId" in body
    ? body.questionId : undefined;
  if (typeof questionId !== "string") {
    return NextResponse.json({ error: "questionId is required" }, { status: 400 });
  }

  const [pages, questions] = await Promise.all([loadPages(), loadQuestions()]);
  const question = questions.find((q) => q.question_id === questionId);
  if (!question) return NextResponse.json({ error: "Unknown questionId" }, { status: 404 });

  return NextResponse.json(await draftReply(question, pages, askOpenRouter));
}
