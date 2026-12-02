import type { ReactElement } from "react";
import { AssessmentForm } from "@/components/AssessmentForm";
import { Markdown } from "@/components/Markdown";
import { Button } from "@/components/ui/button";
import { useLearning } from "@/providers/learning";
import type { LessonView } from "@/providers/types";

export function LessonPage({ lesson }: { lesson: LessonView }): ReactElement {
  const learning = useLearning();
  if (lesson.status === "LOCKED") {
    return (
      <div className="space-y-4">
        <div className="panel space-y-2">
          <p className="text-xs font-medium text-lesson">{lesson.moduleTitle} · Урок {lesson.number}</p>
          <h2 className="text-xl font-semibold tracking-tight">Эта ветка ещё закрыта</h2>
          <p className="text-sm text-muted">
            Сначала пройди карточки и контрольную предыдущих веток: дерево открывает следующий шаг
            только после текущего.
          </p>
          <Button asChild variant="outline" className="mt-2"><a href="#/roadmap">Вернуться к древу курса</a></Button>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <article className="panel space-y-4" aria-labelledby="lesson-title">
        <p className="text-xs font-medium text-lesson">{lesson.moduleTitle} · Урок {lesson.number}</p>
        <h2 id="lesson-title" className="text-xl font-semibold tracking-tight">{lesson.title}</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
          {lesson.objectives.map((objective) => <li key={objective}>{objective}</li>)}
        </ul>
        <Markdown>{lesson.contentMd}</Markdown>
        <div className="flex flex-wrap gap-2">
          {lesson.status === "COMPLETED" ? (
            <span className="self-center text-sm text-library">Урок пройден</span>
          ) : (
            <Button type="button" onClick={() => document.getElementById("lesson-quiz")?.focus()}>К мини-тесту</Button>
          )}
          <Button asChild variant="outline"><a href="#/roadmap">К курсу</a></Button>
        </div>
      </article>
      <div id="lesson-quiz" tabIndex={-1}>
        <AssessmentForm
          assessment={lesson.quiz}
          previous={learning.getAttempts(lesson.quiz.id).at(-1)}
          onSubmit={(answers, attemptId) => learning.submitQuiz(lesson.id, answers, attemptId)}
        />
      </div>
    </div>
  );
}
