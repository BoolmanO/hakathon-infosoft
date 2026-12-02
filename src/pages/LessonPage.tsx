import { useEffect, useRef, useState, type ReactElement } from "react";
import { AssessmentForm } from "@/components/AssessmentForm";
import { Markdown } from "@/components/Markdown";
import { Button } from "@/components/ui/button";
import { useLearning } from "@/providers/learning";
import type { LessonView } from "@/providers/types";

function focusLessonTarget(target: HTMLElement | null | undefined) {
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: "start" });
}

function lessonBody(lesson: LessonView) {
  if (lesson.format === "text") return lesson.contentMd;
  const title = lesson.contentMd.match(/^\s*#\s+([^\r\n]+)\r?\n/);
  return title?.[1].trim() === lesson.title.trim()
    ? lesson.contentMd.slice(title[0].length).trimStart()
    : lesson.contentMd;
}

export function LessonPage({ lesson, focusOnLoad = false }: { lesson: LessonView; focusOnLoad?: boolean }): ReactElement {
  const learning = useLearning();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const proseRef = useRef<HTMLDivElement>(null);
  const sourcesRef = useRef<HTMLHeadingElement>(null);
  const outlineRef = useRef<HTMLDetailsElement>(null);
  const [sections, setSections] = useState<HTMLHeadingElement[]>([]);
  const body = lessonBody(lesson);
  const reviewHref = `#/review/${lesson.id}`;
  const hasCards = learning.getSnapshot().cards.some(({ lessonId }) => lessonId === lesson.id);
  const module = learning.getRoadmap().find(({ id }) => id === lesson.moduleId);
  const nextLesson = module?.lessons.find(({ status }) => status === "AVAILABLE") ?? learning.getNextLesson();
  const exam = module?.exam;
  const eligibleExam = exam?.status === "AVAILABLE" || exam?.status === "FAILED";
  const nextAction = eligibleExam ? { href: `#/exam/${lesson.moduleId}`, label: "К контрольной" }
    : nextLesson && nextLesson.id !== lesson.id ? { href: `#/lesson/${nextLesson.id}`, label: "Следующий урок" }
    : { href: "#/roadmap", label: "К карте курса" };
  const finished = lesson.status !== "AVAILABLE";
  const previous = learning.getAttempts(lesson.quiz.id).at(-1);
  const hasSources = Boolean(lesson.citations?.length);
  const canTakeQuiz = lesson.quiz.questions.length > 0;
  const nextButton = <Button asChild><a href={nextAction.href}>{nextAction.label}</a></Button>;

  useEffect(() => {
    const headings = [...(proseRef.current?.querySelectorAll<HTMLHeadingElement>(".markdown > h2") ?? [])];
    setSections(headings.filter((heading) => heading.textContent?.trim()));
  }, [body]);

  useEffect(() => {
    if (focusOnLoad) titleRef.current?.focus({ preventScroll: true });
  }, [focusOnLoad]);

  return (
    <div className="lesson-view space-y-(--space-24)">
      <article className="panel lesson-article" aria-labelledby="lesson-title">
        <header className="lesson-header">
          <div className="lesson-meta">
            <a href="#/roadmap" className="wrap-anywhere text-primary hover:underline">{lesson.moduleTitle}</a>
            <span className="shrink-0">Урок {lesson.number}</span>
          </div>
          <h1 className="page-title wrap-anywhere" id="lesson-title" ref={titleRef} tabIndex={-1}>{lesson.title}</h1>
          {finished && (
            <p className="text-sm font-medium text-great">
              {lesson.status === "COMPLETED" ? "Урок пройден" : "Зачтён диагностикой"}
            </p>
          )}
          {(finished || hasSources || hasCards) && (
            <div className="lesson-actions">
              {finished && nextButton}
              {hasSources && <button className="lesson-text-action" type="button" onClick={() => focusLessonTarget(sourcesRef.current)}>Источники</button>}
              {hasCards && <a className="lesson-text-action text-tertiary" href={reviewHref}>Карточки урока</a>}
            </div>
          )}
        </header>

        {lesson.objectives.length > 0 && (
          <section className="lesson-objectives" aria-labelledby="lesson-objectives">
            <h2 id="lesson-objectives" className="font-semibold">Чему научишься</h2>
            <ul className="list-disc space-y-(--space-3) pl-(--space-24)">
              {lesson.objectives.map((objective) => <li key={objective} className="wrap-anywhere">{objective}</li>)}
            </ul>
          </section>
        )}

        {sections.length > 1 && (
          <details className="lesson-outline" ref={outlineRef}>
            <summary className="cursor-pointer font-medium">Содержание урока</summary>
            <ol className="list-decimal space-y-(--space-3) pl-(--space-24)">
              {sections.map((heading, index) => (
                <li key={index}>
                  <button className="lesson-text-action text-left" type="button" onClick={() => {
                    if (outlineRef.current) outlineRef.current.open = false;
                    focusLessonTarget(heading);
                  }}>{heading.textContent}</button>
                </li>
              ))}
            </ol>
          </details>
        )}

        <div className="lesson-prose" ref={proseRef}>
          <Markdown format={lesson.format} lesson>{body}</Markdown>
        </div>

        {hasSources && (
          <section className="lesson-sources space-y-(--space-6) text-sm" aria-labelledby="lesson-sources">
            <h2 id="lesson-sources" ref={sourcesRef} tabIndex={-1} className="font-semibold text-secondary">Источники</h2>
            <ul className="list-disc space-y-(--space-3) pl-(--space-24) text-muted">
              {lesson.citations?.map(({ id, filename, page }) => (
                <li key={id} className="wrap-anywhere">{filename}{page !== undefined ? `, стр. ${page}` : ""}</li>
              ))}
            </ul>
          </section>
        )}
      </article>
      {canTakeQuiz && (
        <AssessmentForm
          assessment={{ ...lesson.quiz, title: "Мини-тест" }}
          previous={previous}
          draftKey={`kerno.quiz-draft:${lesson.quiz.id}`}
          reviewHref={reviewHref}
          completionAction={nextButton}
          onSubmit={(answers, attemptId) => learning.submitQuiz(lesson.id, answers, attemptId)}
        />
      )}
      <button className="lesson-text-action" type="button" onClick={() => focusLessonTarget(titleRef.current)}>К началу урока</button>
    </div>
  );
}
