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
    <main className="review">
      <div className="review-heading">
        <h1>Карточки повторения</h1>
        <span className="review-count" role="status">Осталось {remaining.length} из {demoCards.length}</span>
      </div>

      {card ? (
        <section className="flashcard" aria-label="Текущая карточка">
          <p className="card-label">Вопрос</p>
          <h2>{card.question}</h2>
          <div id="card-answer" hidden={!revealed}>
            <p className="card-label">Ответ</p>
            <p className="card-solution">{card.answer}</p>
            <p className="card-explanation">{card.explanation}</p>
          </div>

          {revealed ? (
            <div className="rating-options" role="group" aria-label="Оценить ответ">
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
        <section className="flashcard" aria-label="Итог повторения">
          <h2>Все карточки повторены</h2>
          <button type="button" onClick={() => setRemaining(demoCards)}>Начать заново</button>
        </section>
      )}
    </main>
  );
}
