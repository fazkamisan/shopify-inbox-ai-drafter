import { QuestionDrafter } from "@/components/question-drafter";
import { loadPages, loadQuestions } from "@/lib/drafter/store-data";

export default async function HomePage() {
  const [pages, questions] = await Promise.all([loadPages(), loadQuestions()]);
  // Send the browser only what it shows.
  const items = questions.map((q) => ({
    id: q.question_id,
    text: q.question_text,
    productTitle: pages.get(q.product_id)?.title ?? "No linked product page",
  }));

  return (
    <main>
      <h1>Shopper questions</h1>
      <p className="muted">Pick a question to draft a reply from its product page.</p>
      <QuestionDrafter items={items} />
    </main>
  );
}
