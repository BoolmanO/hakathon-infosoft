import { useState } from "react";

const demoCards = [
  {
    question: "Чему равна производная x⁴?",
    answer: "4x³",
    explanation: "Вынеси показатель 4 перед степенью и уменьши показатель на один.",
  },
  {
    question: "Чему равна производная x²?",
    answer: "2x",
    explanation: "Показатель 2 становится коэффициентом, а новая степень равна 1.",
  },
];

const ratings = ["Снова", "Трудно", "Хорошо", "Легко"] as const;
const flashcardClassName =
  "rounded-xl border border-line border-t-[3px] border-t-muted bg-paper p-[clamp(1rem,5vw,2rem)]";
const cardLabelClassName = "mb-1 text-[0.875rem] font-semibold text-muted";
const cardHeadingClassName = "mb-5 text-[clamp(1.25rem,5vw,1.75rem)] leading-tight font-bold";

export function FlashcardReviewPage() {
  const [remaining, setRemaining] = useState(demoCards);
  const [revealed, setRevealed] = useState(false);
  const card = remaining[0];

  function rate(rating: (typeof ratings)[number]) {
    const next = remaining.slice(1);
    if (rating === "Снова") next.push(card);
    setRemaining(next);
    setRevealed(false);
  }

  return (
    <main className="page-container py-[clamp(1.5rem,6vh,3rem)]">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h1 className="text-[clamp(1.75rem,5vw,2.5rem)] font-bold tracking-[-0.045em]">Карточки повторения</h1>
        <span className="text-[0.875rem] leading-normal font-semibold text-muted" role="status">
          Осталось {remaining.length} из {demoCards.length}
        </span>
      </div>

      {card ? (
        <section className={flashcardClassName} aria-label="Текущая карточка">
          <p className={cardLabelClassName}>Вопрос</p>
          <h2 className={cardHeadingClassName}>{card.question}</h2>
          <div id="card-answer" hidden={!revealed}>
            <p className={cardLabelClassName}>Ответ</p>
            <p className="text-[1.75rem] font-semibold">{card.answer}</p>
            <p className="mt-1 mb-4 leading-normal">{card.explanation}</p>
          </div>

          {revealed ? (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-2" role="group" aria-label="Оценить ответ">
              {ratings.map((rating) => (
                <button key={rating} type="button" onClick={() => rate(rating)}>{rating}</button>
              ))}
            </div>
          ) : (
            <button type="button" aria-expanded={revealed} aria-controls="card-answer" onClick={() => setRevealed(true)}>
              Показать ответ
            </button>
          )}
        </section>
      ) : (
        <section className={flashcardClassName} aria-label="Итог повторения">
          <h2 className={cardHeadingClassName}>Все карточки повторены</h2>
          <button type="button" onClick={() => setRemaining(demoCards)}>Начать заново</button>
        </section>
      )}
    </main>
  );
}
