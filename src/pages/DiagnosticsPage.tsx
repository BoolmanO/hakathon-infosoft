import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactElement } from "react";
import { AssessmentQuestion } from "@/components/AssessmentQuestion";
import { validateFreeText } from "@/lib/llm";
import { Button } from "@/components/ui/button";
import { nextDiagnosticStep, type DiagnosticResponse } from "@/providers/diagnostic";
import { useLearning } from "@/providers/learning";

export function DiagnosticsPage(): ReactElement {
  const learning = useLearning();
  const { knowledgeProfile } = useSyncExternalStore(learning.subscribe, learning.getSnapshot);
  const [taking, setTaking] = useState(!knowledgeProfile);
  const [responses, setResponses] = useState<DiagnosticResponse[]>([]);
  const [answer, setAnswer] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const attemptId = useRef<string>();
  const step = taking ? nextDiagnosticStep(responses) : null;
  const questionId = step?.question.id;

  useEffect(() => { heading.current?.focus(); }, [questionId, taking]);

  async function save(result: readonly DiagnosticResponse[]) {
    if (pending) return;
    setError("");
    setPending(true);
    try {
      attemptId.current ??= crypto.randomUUID();
      await learning.submitAdaptiveDiagnostic(result, attemptId.current);
      setTaking(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : typeof cause === "string" ? cause : "Не удалось сохранить диагностику.");
    } finally {
      setPending(false);
    }
  }

  function advance(response: string | null) {
    if (!step) return;
    const next = [...responses, { questionId: step.question.id, answer: response }];
    setResponses(next);
    setAnswer("");
    if (!nextDiagnosticStep(next)) void save(next);
  }

  async function submitAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!step || !answer.trim() || pending) return;
    // Свободный текстовый ответ проверяем на осмысленность, выбор варианта — нет.
    if (step.question.kind === "short") {
      setPending(true);
      setError("");
      try {
        await validateFreeText(answer, { fallbackHint: "Ответьте на вопрос обычным предложением." });
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Введены неправильные данные.");
        return;
      } finally {
        setPending(false);
      }
    }
    advance(answer);
  }

  return (
    <div className="space-y-4">
      {taking && step ? (
        <section className="panel space-y-4" aria-labelledby="diagnostic-step">
          <div>
            <h2 ref={heading} tabIndex={-1} id="diagnostic-step" className="text-lg font-semibold">
              Вопрос {step.number}
            </h2>
            <p className="text-sm text-muted">До {step.maxQuestions} вопросов · сложность {step.difficulty} из 5</p>
          </div>
          <form className="space-y-4" onSubmit={submitAnswer}>
            <AssessmentQuestion key={questionId} question={step.question} answer={answer} onAnswer={setAnswer} />
            {error && <p role="alert" className="text-sm text-review">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={!answer.trim() || pending}>{pending ? "Проверяем…" : "Ответить"}</Button>
              <Button type="button" variant="outline" onClick={() => advance(null)}>Не знаю</Button>
            </div>
          </form>
        </section>
      ) : taking ? (
        <section className="panel space-y-3" aria-busy={pending}>
          <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold">Диагностика завершена</h2>
          {error ? (
            <>
              <p role="alert" className="text-sm text-review">{error}</p>
              <Button type="button" onClick={() => { void save(responses); }}>Повторить сохранение</Button>
            </>
          ) : <p role="status" className="text-sm text-muted">Сохраняем профиль…</p>}
        </section>
      ) : knowledgeProfile && (
        <section className="panel space-y-4" aria-labelledby="diagnostic-result">
          <div>
            <h2 ref={heading} tabIndex={-1} id="diagnostic-result" className="text-lg font-semibold">Профиль знаний</h2>
            <p className="text-sm text-primary">Оценка уровня {knowledgeProfile.estimated_level} из 5</p>
          </div>
          <div>
            <h3 className="text-sm font-semibold">Освоенные темы</h3>
            <p className="text-sm text-muted">{knowledgeProfile.known_topics.join(", ") || "Пока не подтверждены"}</p>
          </div>
          <div>
            <h3 className="text-sm font-semibold">Темы для повторения</h3>
            <p className="text-sm text-muted">{knowledgeProfile.weak_topics.join(", ") || "Все проверенные темы освоены"}</p>
          </div>
          <Button type="button" variant="outline" onClick={() => {
            attemptId.current = undefined;
            setResponses([]);
            setAnswer("");
            setTaking(true);
          }}>Пройти ещё раз</Button>
        </section>
      )}
      <a href="#/roadmap" className="inline-block text-sm text-primary underline underline-offset-4">К курсу</a>
    </div>
  );
}
