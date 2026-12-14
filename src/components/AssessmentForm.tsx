import ArrowRight from "lucide-react/icons/arrow-right";
import Layers from "lucide-react/icons/layers";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactElement, type ReactNode } from "react";
import { AssessmentQuestion } from "@/components/AssessmentQuestion";
import { Markdown } from "@/components/Markdown";
import { Button } from "@/components/ui/button";
import { mistakeCardId } from "@/providers/mistake-cards";
import type { Answers, AssessmentResult, AssessmentView, Flashcard } from "@/providers/types";

type AssessmentFormProps = {
  assessment: AssessmentView;
  previous?: AssessmentResult;
  reviewHref?: string;
  onRetry?: () => void;
  draftKey?: string;
  completionAction?: ReactNode;
  quizMistakes?: { cards: readonly Flashcard[]; browseHref: string; practiceHref: string };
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

export function AssessmentForm({ assessment, previous, reviewHref = "#/review", onRetry, onSubmit, draftKey, completionAction, quizMistakes }: AssessmentFormProps): ReactElement {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);
  const attemptId = useRef<string | undefined>(undefined);
  const [answers, setAnswers] = useState(() => readDraft(draftKey, assessment.questions));
  const [result, setResult] = useState(() => Object.keys(answers).length ? undefined : previous);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLParagraphElement>(null);
  const answeredCount = assessment.questions.filter(({ id }) => answers[id]?.trim()).length;
  const savedMistakes = quizMistakes && result ? new Map(result.answers.flatMap(({ questionId, answered, correct }) => {
    if (!answered || correct) return [];
    const card = quizMistakes.cards.find(({ id }) => id === mistakeCardId("QUIZ_MISTAKE", result.assessmentId, questionId));
    return card ? [[questionId, card] as const] : [];
  })) : undefined;
  const newMistakes = savedMistakes && result
    ? [...savedMistakes.values()].filter(({ id }) => result.addedCardIds.includes(id)).length : 0;
  const existingMistakes = (savedMistakes?.size ?? 0) - newMistakes;
  const hasDueMistake = [...(savedMistakes?.values() ?? [])].some(({ schedule }) => Date.parse(schedule.dueAt) <= Date.now());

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
    if (!answeredCount) {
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
          <p role="status" className={`assessment-result motion-enter-surface ${result.passed ? "bg-great-soft text-great" : "bg-alarm-soft text-alarm"}`}>
            {result.percent}% · {result.passed ? "Зачёт" : "Ниже порога"} ({assessment.passingPercent}%)
          </p>
          {draftKey && (
            <p className="text-sm text-muted">
              Верных ответов: {result.answers.filter(({ correct }) => correct).length} из {result.answers.length}
            </p>
          )}
          {quizMistakes && Boolean(savedMistakes?.size) && (
            <section className="motion-enter-surface space-y-(--space-12) rounded-16 border border-tertiary-line bg-tertiary-soft p-(--space-12)" aria-label="Карточки из ошибок">
              <div className="space-y-(--space-3)">
                <p className="flex items-center gap-(--space-6) font-semibold text-tertiary">
                  <Layers className="size-4 shrink-0" aria-hidden="true" /> Ошибки сохранены в карточках
                </p>
                <p className="text-sm text-muted">
                  {[newMistakes ? `Новых: ${newMistakes}` : "", existingMistakes ? `Уже были в колоде: ${existingMistakes}` : ""].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="flex flex-wrap gap-(--space-6)">
                {hasDueMistake && <Button asChild><a href={quizMistakes.practiceHref}><span>Повторить ошибки</span><ArrowRight aria-hidden="true" /></a></Button>}
                {(!hasDueMistake || quizMistakes.browseHref !== quizMistakes.practiceHref) &&
                  <Button asChild variant="outline"><a href={quizMistakes.browseHref}>Карточки ошибок</a></Button>}
              </div>
            </section>
          )}
          {((result.addedCardIds.length > 0 && !savedMistakes?.size) || (result.passed && completionAction)) && (
            <div className="lesson-actions">
              {result.passed && completionAction}
              {result.addedCardIds.length > 0 && !savedMistakes?.size && (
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
                <div className="flex flex-wrap items-baseline gap-(--space-6)">
                  <p className={answer.correct ? "text-great" : "text-alarm"}>
                    {answer.correct ? "Верно" : answer.answered ? "Ошибка" : "Без ответа"}
                  </p>
                  {savedMistakes?.has(answer.questionId) && (
                    <span className="rounded-8 bg-tertiary-soft px-(--space-6) py-(--space-3) text-xs font-medium text-tertiary">
                      {result.addedCardIds.includes(savedMistakes.get(answer.questionId)!.id) ? "Новая карточка" : "Уже в карточках"}
                    </span>
                  )}
                </div>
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
          {quizMistakes && <p className="text-sm text-muted">Неверные ответы автоматически попадут в карточки. Пропущенные вопросы карточек не создают.</p>}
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
