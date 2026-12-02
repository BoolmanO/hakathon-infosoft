import type { ReactElement } from "react";
import { AssessmentForm } from "@/components/AssessmentForm";
import { Markdown } from "@/components/Markdown";
import { Button } from "@/components/ui/button";
import { useLearning } from "@/providers/learning";
import type { LessonView } from "@/providers/types";

export function LessonPage({ lesson }: { lesson: LessonView }): ReactElement {
  const learning = useLearning();
  const reviewHref = `#/review/${lesson.id}`;
  const hasCards = learning.getSnapshot().cards.some(({ lessonId }) => lessonId === lesson.id);
  const module = learning.getRoadmap().find(({ id }) => id === lesson.moduleId);
  const nextLesson = module?.lessons.find(({ status }) => status === "AVAILABLE");
  const canOpenExam = module?.exam && module.exam.status !== "LOCKED";
  return (
    <div className="space-y-4">
      <article className="panel space-y-4" aria-labelledby="lesson-title">
        <p className="text-xs font-medium text-quaternary">{lesson.moduleTitle} · Урок {lesson.number}</p>
        <h2 id="lesson-title" className="text-xl font-semibold tracking-tight">{lesson.title}</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
          {lesson.objectives.map((objective) => <li key={objective}>{objective}</li>)}
        </ul>
        <Markdown format={lesson.format}>{lesson.contentMd}</Markdown>
        {lesson.citations && lesson.citations.length > 0 && (
          <section className="space-y-1 border-t border-line pt-3 text-sm" aria-label="Источники урока">
            <h3 className="font-medium text-secondary">Источники</h3>
            <ul className="list-disc space-y-1 pl-5 text-muted">
              {lesson.citations.map(({ id, filename, page }) => (
                <li key={id} className="wrap-anywhere">{filename}{page !== undefined ? `, стр. ${page}` : ""}</li>
              ))}
            </ul>
          </section>
        )}
        <div className="flex flex-wrap gap-2">
          {lesson.status === "COMPLETED" ? (
            <>
              <span className="self-center text-sm text-secondary">Урок пройден</span>
              {canOpenExam ? (
                <Button asChild><a href={`#/exam/${lesson.moduleId}`}>К контрольной</a></Button>
              ) : nextLesson && (
                <Button asChild><a href={`#/lesson/${nextLesson.id}`}>Следующий урок</a></Button>
              )}
            </>
          ) : (
            <Button type="button" onClick={() => document.getElementById("lesson-quiz")?.focus()}>К мини-тесту</Button>
          )}
          <Button asChild variant="outline"><a href="#/roadmap">К курсу</a></Button>
          {hasCards && <Button asChild variant="outline"><a href={reviewHref}>Карточки урока</a></Button>}
        </div>
      </article>
      <div id="lesson-quiz" tabIndex={-1}>
        <AssessmentForm
          assessment={lesson.quiz}
          previous={learning.getAttempts(lesson.quiz.id).at(-1)}
          reviewHref={reviewHref}
          onSubmit={(answers, attemptId) => learning.submitQuiz(lesson.id, answers, attemptId)}
        />
      </div>
    </div>
  );
}
