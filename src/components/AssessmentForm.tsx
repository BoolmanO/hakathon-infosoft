import { useEffect, useId, useRef, useState, type FormEvent, type ReactElement } from "react";
import { Markdown } from "@/components/Markdown";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Answers, AssessmentResult, AssessmentView } from "@/providers/types";

type AssessmentFormProps = {
  assessment: AssessmentView;
  previous?: AssessmentResult;
  onSubmit: (answers: Answers, attemptId: string) => Promise<AssessmentResult>;
};

export function AssessmentForm({ assessment, previous, onSubmit }: AssessmentFormProps): ReactElement {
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
          <p role="status" className={result.passed ? "text-library" : "text-lesson"}>
            {result.percent}% · {result.passed ? "Зачёт" : "Ниже порога"} ({assessment.passingPercent}%)
          </p>
          {result.addedCardIds.length > 0 && (
            <a href="#/review" className="text-sm text-review underline underline-offset-4">
              К повторению · добавлено карточек {result.addedCardIds.length}
            </a>
          )}
          <ol className="space-y-3">
            {result.answers.map((answer) => (
              <li key={answer.questionId} className="space-y-2 border-t border-line pt-3">
                <Markdown>{answer.promptMd}</Markdown>
                <p className={answer.correct ? "text-library" : "text-lesson"}>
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
            setAnswers({});
            attemptId.current = undefined;
            moveFocus.current = true;
            setResult(undefined);
          }}>
            Попробовать ещё раз
          </Button>
        </>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-muted">Порог зачёта {assessment.passingPercent}%</p>
          {assessment.questions.map((question, index) => {
            const promptId = `${id}-question-${index}`;
            return (
              <div className="min-w-0 space-y-2" key={question.id}>
                <div id={promptId}><Markdown links={false}>{question.promptMd}</Markdown></div>
                {question.kind === "short" ? (
                  <Input aria-labelledby={promptId} value={answers[question.id] ?? ""}
                    onChange={(event) => setAnswers({ ...answers, [question.id]: event.target.value })} />
                ) : (
                  <div role="radiogroup" aria-labelledby={promptId} className="space-y-2">
                    {question.options.map((option) => {
                      const optionId = `${promptId}-${option.id}`;
                      return (
                        <div key={option.id} className="relative flex items-start gap-2 rounded-md border border-line px-3 py-2 has-checked:border-primary-line has-checked:bg-primary-soft">
                          <input id={optionId} aria-labelledby={`${optionId}-text`} className="peer mt-1 focus-visible:outline-none"
                            type="radio" name={promptId} value={option.id} checked={answers[question.id] === option.id}
                            onChange={() => setAnswers({ ...answers, [question.id]: option.id })} />
                          <label htmlFor={optionId} className="absolute inset-0 cursor-pointer">
                            <span className="sr-only">{option.labelMd}</span>
                          </label>
                          <div id={`${optionId}-text`} className="min-w-0 peer-focus-visible:underline peer-focus-visible:underline-offset-4">
                            <Markdown links={false}>{option.labelMd}</Markdown>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          <Button type="submit" disabled={pending}>{pending ? "Сохраняем…" : "Проверить ответы"}</Button>
          {error && <p className="text-sm text-review" role="alert">{error}</p>}
        </form>
      )}
    </section>
  );
}
