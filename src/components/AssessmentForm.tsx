import { useEffect, useId, useRef, useState, type FormEvent, type ReactElement } from "react";
import { AssessmentQuestion } from "@/components/AssessmentQuestion";
import { Markdown } from "@/components/Markdown";
import { Button } from "@/components/ui/button";
import type { Answers, AssessmentResult, AssessmentView } from "@/providers/types";

type AssessmentFormProps = {
  assessment: AssessmentView;
  previous?: AssessmentResult;
  reviewHref?: string;
  onRetry?: () => void;
  onSubmit: (answers: Answers, attemptId: string) => Promise<AssessmentResult>;
};

export function AssessmentForm({ assessment, previous, reviewHref = "#/review", onRetry, onSubmit }: AssessmentFormProps): ReactElement {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);
  const attemptId = useRef<string>();
  const [answers, setAnswers] = useState<Answers>({});
  const [result, setResult] = useState(previous);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (moveFocus.current) {
      heading.current?.focus();
      moveFocus.current = false;
    }
  }, [result]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      attemptId.current ??= crypto.randomUUID();
      const graded = await onSubmit(answers, attemptId.current);
      requestAnimationFrame(() => heading.current?.scrollIntoView({ block: "nearest" }));
      moveFocus.current = true;
      setResult(graded);
      setError("");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Не удалось сохранить результат.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="panel space-y-4" aria-labelledby={id}>
      <h2 ref={heading} tabIndex={-1} id={id} className="text-lg font-semibold">{assessment.title}</h2>
      {result ? (
        <>
          <p role="status" className={result.passed ? "text-secondary" : "text-quaternary"}>
            {result.percent}% · {result.passed ? "Зачёт" : "Ниже порога"} ({assessment.passingPercent}%)
          </p>
          {result.addedCardIds.length > 0 && (
            <a href={reviewHref} className="text-sm text-tertiary underline underline-offset-4">
              К повторению · добавлено карточек {result.addedCardIds.length}
            </a>
          )}
          <ol className="space-y-3">
            {result.answers.map((answer) => (
              <li key={answer.questionId} className="space-y-2 border-t border-line pt-3">
                <Markdown>{answer.promptMd}</Markdown>
                <p className={answer.correct ? "text-secondary" : "text-quaternary"}>
                  {answer.correct ? "Верно" : answer.answered ? "Ошибка" : "Без ответа"}
                </p>
                {answer.answered && (
                  <div className="text-sm text-muted">
                    <p>Твой ответ</p>
                    {answer.submittedAnswerMd ? <Markdown>{answer.submittedAnswerMd}</Markdown> : (
                      <p className="wrap-anywhere">{answer.submittedAnswer}</p>
                    )}
                  </div>
                )}
                {!answer.correct && (
                  <div className="text-sm"><p>Правильный ответ</p><Markdown>{answer.correctAnswerMd}</Markdown></div>
                )}
                <Markdown>{answer.explanationMd}</Markdown>
              </li>
            ))}
          </ol>
          <Button type="button" variant="outline" onClick={() => {
            if (onRetry) {
              onRetry();
              return;
            }
            setAnswers({});
            attemptId.current = undefined;
            moveFocus.current = true;
            setResult(undefined);
          }}>
            {onRetry ? "Новый вариант" : "Попробовать ещё раз"}
          </Button>
        </>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-muted">Порог зачёта {assessment.passingPercent}%</p>
          {assessment.questions.map((question) => (
            <AssessmentQuestion key={question.id} question={question} answer={answers[question.id] ?? ""}
              onAnswer={(answer) => setAnswers((current) => ({ ...current, [question.id]: answer }))} />
          ))}
          <Button type="submit" disabled={pending}>{pending ? "Сохраняем…" : "Проверить ответы"}</Button>
          {error && <p className="text-sm text-error" role="alert">{error}</p>}
        </form>
      )}
    </section>
  );
}
