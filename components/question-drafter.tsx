"use client";

import { useRef, useState } from "react";

import type { Draft } from "@/lib/drafter/types";

interface Item {
  id: string;
  text: string;
  productTitle: string;
}

type Result = { state: "loading" } | { state: "error" } | { state: "done"; draft: Draft };

export function QuestionDrafter({ items }: { items: Item[] }) {
  const [selected, setSelected] = useState<Item | null>(null);
  const [result, setResult] = useState<Result>({ state: "loading" });
  const latestId = useRef("");

  async function choose(item: Item) {
    latestId.current = item.id;
    setSelected(item);
    setResult({ state: "loading" });
    let next: Result;
    try {
      const response = await fetch("/api/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: item.id }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      next = { state: "done", draft: (await response.json()) as Draft };
    } catch (error) {
      console.error("Draft request failed", error);
      next = { state: "error" };
    }
    // Ignore a slow answer if another question was picked meanwhile.
    if (latestId.current === item.id) setResult(next);
  }

  return (
    <div className="columns">
      <ul className="questions">
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" aria-pressed={selected?.id === item.id} onClick={() => choose(item)}>
              <span className="muted">{item.id} · {item.productTitle}</span>
              <span>{item.text}</span>
            </button>
          </li>
        ))}
      </ul>

      <section className="draft" aria-live="polite">
        {!selected && <p className="muted">No question selected.</p>}
        {selected && (
          <>
            <p className="muted">{selected.id} · {selected.productTitle}</p>
            <p>{selected.text}</p>
            <h2>Draft reply</h2>
            {result.state === "loading" && <p className="muted">Drafting…</p>}
            {result.state === "error" && <p className="warning">Couldn’t draft a reply. Try again.</p>}
            {result.state === "done" && <DraftDetails draft={result.draft} />}
          </>
        )}
      </section>
    </div>
  );
}

function DraftDetails({ draft }: { draft: Draft }) {
  return (
    <>
      <p className="reply">{draft.reply}</p>
      {draft.reviewNote && <p className="warning">Check before sending: {draft.reviewNote}</p>}
      {draft.modelFailed && <p className="warning">The AI check didn’t run, so this is a placeholder.</p>}
      <dl>
        <dt>Why</dt>
        <dd>{draft.reason}</dd>
        {draft.evidence && (
          <>
            <dt>Page text used</dt>
            <dd>{draft.evidence}</dd>
          </>
        )}
      </dl>
    </>
  );
}
