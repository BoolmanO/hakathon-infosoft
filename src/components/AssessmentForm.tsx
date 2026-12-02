import { useEffect, useId, useRef, useState, type FormEvent, type ReactElement, type ReactNode } from "react";
import { AssessmentQuestion } from "@/components/AssessmentQuestion";
import { Markdown } from "@/components/Markdown";
import { Button } from "@/components/ui/button";
import type { Answers, AssessmentResult, AssessmentView } from "@/providers/types";

type AssessmentFormProps = {
  assessment: AssessmentView;
  previous?: AssessmentResult;
  reviewHref?: string;
  onRetry?: () => void;
  draftKey?: string;
  completionAction?: ReactNode;
  onSubmit: (answers: Answers, attemptId: string) => Promise<AssessmentResult>;
};

function readDraft(key: string | undefined, questions: AssessmentView["questions"]): Answers {
  if (!key) return {};
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
    if (!saved || typeof saved !== "object") return {};
    return Object.fromEntries(questions.flatMap((question) => {
      const answer = (saved as Record<string, unknown>)[question.id];
      return typeof answer === "string" && answer.trim()
        && (question.kind === "short" || question.options.some(({ id }) => id === answer))
        ? [[question.id, answer]] : [];
    }));
  } catch {
    return {};
  }
}

function saveDraft(key: string | undefined, answers: Answers) {
  if (!key) return;
  try {
    if (Object.values(answers).some((answer) => answer.trim())) localStorage.setItem(key, JSON.stringify(answers));
    else localStorage.removeItem(key);
  } catch {
    // Answers remain available while the form is open.
  }
}

export function AssessmentForm({ assessment, previous, reviewHref = "#/review", onRetry, onSubmit, draftKey, completionAction }: AssessmentFormProps): ReactElement {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);
  const attemptId = useRef<string>();
  const [answers, setAnswers] = useState(() => readDraft(draftKey, assessment.questions));
  const [result, setResult] = useState(() => Object.keys(answers).length ? undefined : previous);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLParagraphElement>(null);
  const answeredCount = assessment.questions.filter(({ id }) => answers[id]?.trim()).length;

  useEffect(() => {
    if (!result) saveDraft(draftKey, answers);
  }, [answers, draftKey, result]);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  useEffect(() => {
    if (moveFocus.current) {
      heading.current?.focus();
      moveFocus.current = false;
    }
  }, [result]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (draftKey && !answeredCount) {
      setError("Ответь хотя бы на один вопрос.");
      return;
    }
    setPending(true);
    setError("");
    try {
      attemptId.current ??= crypto.randomUUID();
      const graded = await onSubmit(answers, attemptId.current);
      saveDraft(draftKey, {});
      moveFocus.current = true;
      setResult(graded);
      setError("");
    } catch (error) {
      setError(error instanceof Error ? error.message : typeof error === "string" ? error : "Не удалось сохранить результат.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={`panel space-y-(--space-12) ${draftKey ? "lesson-assessment" : ""}`} aria-labelledby={id}>
      <h2 ref={heading} tabIndex={-1} id={id} className={draftKey ? "text-2xl leading-tight" : "text-lg font-semibold"}>{assessment.title}</h2>
      {result ? (
        <>
          <p role="status" className={`assessment-result ${result.passed ? "bg-great-soft text-great" : "bg-alarm-soft text-alarm"}`}>
            {result.percent}% · {result.passed ? "Зачёт" : "Ниже порога"} ({assessment.passingPercent}%)
          </p>
          {draftKey && (
            <p className="text-sm text-muted">
              Верных ответов: {result.answers.filter(({ correct }) => correct).length} из {result.answers.length}
            </p>
          )}
          {(result.addedCardIds.length > 0 || (result.passed && completionAction)) && (
            <div className="lesson-actions">
              {result.passed && completionAction}
              {result.addedCardIds.length > 0 && (
                <a href={reviewHref} className="lesson-text-action text-tertiary">
                  К повторению · добавлено карточек {result.addedCardIds.length}
                </a>
              )}
            </div>
          )}
          <ol className="space-y-(--space-12)">
            {result.answers.map((answer, index) => (
              <li key={answer.questionId} className="space-y-(--space-6) border-t border-line pt-(--space-12)">
                {draftKey && <p className="text-xs font-medium text-muted">Вопрос {index + 1}</p>}
                <Markdown>{answer.promptMd}</Markdown>
                <p className={answer.correct ? "text-great" : "text-alarm"}>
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
        <form onSubmit={submit} className="space-y-(--space-12)">
          <div className="flex flex-wrap justify-between gap-(--space-6) text-sm text-muted">
            <p>Порог зачёта {assessment.passingPercent}%</p>
            {draftKey && <p aria-live="polite">Отвечено {answeredCount} из {assessment.questions.length}</p>}
          </div>
          <fieldset className="min-w-0 space-y-(--space-12)" disabled={pending}>
            {assessment.questions.map((question, index) => (
              <AssessmentQuestion key={question.id} question={question} answer={answers[question.id] ?? ""}
                number={draftKey ? index + 1 : undefined}
                onAnswer={(answer) => {
                  setError("");
                  setAnswers((current) => ({ ...current, [question.id]: answer }));
                }} />
            ))}
          </fieldset>
          {draftKey && answeredCount > 0 && answeredCount < assessment.questions.length && (
            <p className="text-sm text-muted">Пропущенные вопросы снизят балл.</p>
          )}
          {error && <p id={`${id}-error`} ref={errorRef} tabIndex={-1} className="text-sm text-error" role="alert">{error}</p>}
          <Button type="submit" disabled={pending} aria-describedby={error ? `${id}-error` : undefined}>
            {pending ? "Сохраняем…" : "Проверить ответы"}
          </Button>
        </form>
      )}
    </section>
  );
}
