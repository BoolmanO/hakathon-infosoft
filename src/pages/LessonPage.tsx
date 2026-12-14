import ArrowDown from "lucide-react/icons/arrow-down";
import BookOpen from "lucide-react/icons/book-open";
import BookmarkCheck from "lucide-react/icons/bookmark-check";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { AssessmentForm } from "@/components/AssessmentForm";
import { Markdown } from "@/components/Markdown";
import { LessonSources } from "@/components/LessonSources";
import { useReadingBookmark } from "@/components/useReadingBookmark";
import { Button } from "@/components/ui/button";
import { useLearning } from "@/providers/learning";
import type { LessonView } from "@/providers/types";
import "./study.css";

function focusLessonTarget(target: HTMLElement | null | undefined) {
  if (!target) return;
  if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "start" });
}

function lessonBody(lesson: LessonView) {
  if (lesson.format === "text") return lesson.contentMd;
  const title = lesson.contentMd.match(/^\s*#\s+([^\r\n]+)\r?\n/);
  return title?.[1].trim() === lesson.title.trim()
    ? lesson.contentMd.slice(title[0].length).trimStart()
    : lesson.contentMd;
}

export function LessonPage({ lesson, focusOnLoad = false, demo = false }: { lesson: LessonView; focusOnLoad?: boolean; demo?: boolean }): ReactElement {
  const learning = useLearning();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const proseRef = useRef<HTMLDivElement>(null);
  const sourcesRef = useRef<HTMLHeadingElement>(null);
  const quizRef = useRef<HTMLDivElement>(null);
  const outlineRef = useRef<HTMLDetailsElement>(null);
  const [sections, setSections] = useState<HTMLHeadingElement[]>([]);
  const [outlineStartsOpen] = useState(() => window.matchMedia("(min-width: 1050px)").matches);
  const body = lessonBody(lesson);
  const bookmark = useReadingBookmark(lesson.id, body, proseRef);
  const reviewHref = demo ? "#/demo/review" : `#/review/${lesson.id}`;
  const lessonCards = learning.getSnapshot().cards.filter(({ lessonId }) => lessonId === lesson.id);
  const hasCards = lessonCards.length > 0;
  const module = learning.getRoadmap().find(({ id }) => id === lesson.moduleId);
  const nextLesson = module?.lessons.find(({ status }) => status === "AVAILABLE") ?? learning.getNextLesson();
  const exam = module?.exam;
  const eligibleExam = exam?.status === "AVAILABLE" || exam?.status === "FAILED";
  const nextAction = demo ? { href: reviewHref, label: "К карточкам демоурока" } : eligibleExam ? { href: `#/exam/${lesson.moduleId}`, label: "К контрольной" }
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
    <div className="lesson-view study-reader space-y-(--space-24)">
      <article className="panel lesson-article" aria-labelledby="lesson-title">
        <header className="lesson-header study-lesson-header">
          <div className="lesson-meta">
            {demo ? <span className="study-eyebrow"><BookOpen aria-hidden="true" />{lesson.moduleTitle}</span>
              : <a href="#/roadmap" className="study-eyebrow hover:underline"><BookOpen aria-hidden="true" />{lesson.moduleTitle}</a>}
            <span className="study-chip">Урок {lesson.number}</span>
          </div>
          <h1 className="page-title wrap-anywhere" id="lesson-title" ref={titleRef} tabIndex={-1}>{lesson.title}</h1>
          {bookmark.hasBookmark && (
            <div className="study-bookmark">
              <p className="study-eyebrow"><BookmarkCheck aria-hidden="true" />Место чтения сохранено</p>
              <div className="flex flex-wrap gap-(--space-6)">
                <Button type="button" onClick={bookmark.resume}>Продолжить чтение</Button>
                <Button type="button" variant="outline" onClick={() => {
                  bookmark.reset();
                  focusLessonTarget(titleRef.current);
                }}>Начать сначала</Button>
              </div>
            </div>
          )}
          {finished && (
            <p className="text-sm font-medium text-great">
              {lesson.status === "COMPLETED" ? "Урок пройден" : "Зачтён диагностикой"}
            </p>
          )}
          {(finished || hasSources || hasCards || canTakeQuiz) && (
            <div className="lesson-actions">
              {finished && nextButton}
              {!finished && canTakeQuiz && (
                <button className="study-inline-link text-primary" type="button"
                  onClick={() => focusLessonTarget(quizRef.current?.querySelector("h2") ?? quizRef.current)}>
                  К мини-тесту <ArrowDown aria-hidden="true" />
                </button>
              )}
              {hasSources && <button className="lesson-text-action" type="button" onClick={() => focusLessonTarget(sourcesRef.current)}>Источники</button>}
              {hasCards && <a className="lesson-text-action text-tertiary" href={reviewHref}>Карточки урока</a>}
            </div>
          )}
        </header>

        <div className="study-reading-grid" data-outline={sections.length > 1 || undefined}>
          {sections.length > 1 && (
            <details className="lesson-outline study-lesson-outline" open={outlineStartsOpen} ref={outlineRef}>
              <summary className="cursor-pointer font-medium">Содержание урока</summary>
              <ol className="list-decimal space-y-(--space-3) pl-(--space-24)">
                {sections.map((heading, index) => (
                  <li key={index}>
                    <button className="lesson-text-action text-left" type="button" onClick={() => {
                      if (outlineRef.current && !outlineStartsOpen) outlineRef.current.open = false;
                      focusLessonTarget(heading);
                    }}>{heading.textContent}</button>
                  </li>
                ))}
              </ol>
            </details>
          )}

          <div className="study-reading-content">
            {lesson.objectives.length > 0 && (
              <section className="lesson-objectives" aria-labelledby="lesson-objectives">
                <h2 id="lesson-objectives" className="font-semibold">Чему научишься</h2>
                <ul className="list-disc space-y-(--space-3) pl-(--space-24)">
                  {lesson.objectives.map((objective) => <li key={objective} className="wrap-anywhere">{objective}</li>)}
                </ul>
              </section>
            )}

            <div className="lesson-prose" ref={proseRef}>
              <Markdown format={lesson.format} lesson>{body}</Markdown>
            </div>

            {lesson.citations && lesson.citations.length > 0 && (
              <LessonSources courseId={learning.getCourse().id} citations={lesson.citations} headingRef={sourcesRef} />
            )}
          </div>
        </div>
      </article>
      {canTakeQuiz && (
        <div ref={quizRef} tabIndex={-1} className="study-quiz">
          <AssessmentForm
            assessment={{ ...lesson.quiz, title: "Мини-тест" }}
            previous={previous}
            draftKey={`kerno.quiz-draft:${lesson.quiz.id}`}
            reviewHref={reviewHref}
            quizMistakes={{
              cards: lessonCards.filter(({ sourceType }) => sourceType === "QUIZ_MISTAKE"),
              browseHref: demo ? "#/demo/review/mistakes" : `#/all-reviews/${lesson.id}/mistakes`,
              practiceHref: demo ? "#/demo/review/mistakes" : `${reviewHref}/mistakes`,
            }}
            completionAction={nextButton}
            onSubmit={(answers, attemptId) => learning.submitQuiz(lesson.id, answers, attemptId)}
          />
        </div>
      )}
      <button className="lesson-text-action" type="button" onClick={() => focusLessonTarget(titleRef.current)}>К началу урока</button>
    </div>
  );
}
