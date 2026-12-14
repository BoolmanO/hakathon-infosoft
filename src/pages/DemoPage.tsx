import ArrowLeft from "lucide-react/icons/arrow-left";
import BookOpen from "lucide-react/icons/book-open";
import Repeat from "lucide-react/icons/repeat";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { LessonPage } from "@/pages/LessonPage";
import { FlashcardReviewPage } from "@/pages/FlashcardReview";
import { LearningContext, openDemoLearning, type Learning } from "@/providers/learning";
import { demoLessonId } from "@/providers/demo-course";
import "./study.css";

export function DemoPage({ review, mistakesOnly, memoryOnly = false }: { review: boolean; mistakesOnly: boolean; memoryOnly?: boolean }) {
  const [opened, setOpened] = useState<Awaited<ReturnType<typeof openDemoLearning>>>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void openDemoLearning(memoryOnly).then(
      (loaded) => { if (active) setOpened(loaded); },
      (error: unknown) => {
        if (!active) return;
        console.error("Kerno demo initialization failed", error);
        setFailed(true);
      },
    );
    return () => { active = false; };
  }, [attempt, memoryOnly]);

  if (!opened) return (
    <main className="demo-workspace">
      <section className="panel space-y-(--space-12)">
        <h1 className="page-title">Демоурок</h1>
        {failed ? (
          <>
            <p role="alert" className="text-sm text-error">Не удалось открыть хранилище демоурока.</p>
            <Button type="button" onClick={() => { setFailed(false); setAttempt((value) => value + 1); }}>Повторить</Button>
          </>
        ) : <p role="status" className="text-sm text-muted">Открываем демоурок…</p>}
        <p><a href="#/courses" className="lesson-text-action">К своим курсам</a></p>
      </section>
    </main>
  );

  return (
    <LearningContext.Provider value={opened.learning}>
      <DemoReader learning={opened.learning} review={review} mistakesOnly={mistakesOnly} temporary={opened.temporary} />
    </LearningContext.Provider>
  );
}

function DemoReader({ learning, review, mistakesOnly, temporary }: { learning: Learning; review: boolean; mistakesOnly: boolean; temporary: boolean }) {
  const snapshot = useSyncExternalStore(learning.subscribe, learning.getSnapshot);
  const reviewTitle = useRef<HTMLHeadingElement>(null);
  const allDue = learning.listDueCards();
  const queue = mistakesOnly ? allDue.filter(({ sourceType }) => sourceType === "QUIZ_MISTAKE") : allDue;
  const mistakes = snapshot.cards.filter(({ sourceType }) => sourceType === "QUIZ_MISTAKE");
  const lesson = learning.getLesson(demoLessonId);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (review) reviewTitle.current?.focus({ preventScroll: true });
  }, [review, mistakesOnly]);

  return (
    <div className="demo-workspace">
      <header className="demo-header">
        <a href="#/courses" className="study-inline-link text-primary"><ArrowLeft aria-hidden="true" />К своим курсам</a>
        <ThemeToggle compact />
      </header>
      <main className="space-y-(--space-12)">
        <section className="panel demo-banner motion-enter-surface" aria-label="О демоуроке">
          <div className="space-y-(--space-3)">
            <p className="study-eyebrow"><BookOpen aria-hidden="true" />Демо · без ключа и сети</p>
            <p className="text-sm text-muted">Готовый урок, мини-тест и карточки. Прогресс демо не смешивается с твоими курсами.</p>
          </div>
          <nav className="study-actions demo-tabs" aria-label="Разделы демоурока">
            <Button asChild variant={review ? "outline" : "default"}><a href="#/demo" aria-current={review ? undefined : "page"}>Урок</a></Button>
            <Button asChild variant={review ? "default" : "outline"}>
              <a href="#/demo/review" aria-current={review ? "page" : undefined}><Repeat aria-hidden="true" />Карточки{allDue.length > 0 && ` · ${allDue.length}`}</a>
            </Button>
          </nav>
        </section>

        {temporary && (
          <p role="status" className="panel border-tertiary-line bg-tertiary-soft text-sm">
            Хранилище недоступно. Демо работает, но этот прогресс пропадёт после закрытия приложения.
          </p>
        )}
        {review ? (
          <section className="space-y-(--space-12)" aria-labelledby="demo-review-title">
            <h1 id="demo-review-title" ref={reviewTitle} tabIndex={-1} className="page-title">{mistakesOnly ? "Ошибки демоурока" : "Карточки демоурока"}</h1>
            {mistakes.length > 0 && <p className="text-sm text-muted">Карточек из твоих ошибок: {mistakes.length}.</p>}
            <FlashcardReviewPage key={String(mistakesOnly)} queue={queue} lesson={lesson} mistakesOnly={mistakesOnly} demo />
            <Button asChild variant="outline"><a href="#/courses">К своим курсам</a></Button>
          </section>
        ) : <LessonPage lesson={lesson} focusOnLoad demo />}
      </main>
    </div>
  );
}
