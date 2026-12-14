import books from "@/assets/books.svg?no-inline";
import molecule from "@/assets/molecule.webp";
import ArrowRight from "lucide-react/icons/arrow-right";
import BookOpen from "lucide-react/icons/book-open";
import Repeat from "lucide-react/icons/repeat";
import { useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { getCourses, getSelectedCourseId, selectCourse, subscribeCourses, type AppCourse } from "@/providers/courses";
import { openPlannedLearning, type Learning } from "@/providers/learning";
import { collectTodayQueue, QUICK_REVIEW_LIMIT, readTodayLesson, type TodayLesson } from "@/providers/today";
import { FlashcardReviewPage } from "@/pages/FlashcardReview";

type Entry = { course: AppCourse; learning: Learning };
const plural = new Intl.PluralRules("ru");
const dateFormat = new Intl.DateTimeFormat("ru", { weekday: "long", day: "numeric", month: "long" });
function cardLabel(n: number) {
  const form = plural.select(n);
  return `${n} ${form === "one" ? "карточка" : form === "few" ? "карточки" : "карточек"}`;
}

function resume({ courseId, lessonId }: TodayLesson) {
  selectCourse(courseId);
  window.location.hash = `#/lesson/${lessonId}`;
}

export function TodayPage() {
  const courses = useSyncExternalStore(subscribeCourses, getCourses);
  const selected = useSyncExternalStore(subscribeCourses, getSelectedCourseId);
  const planned = useMemo(() => courses.filter((course) => course.id.startsWith("course-") && course.plan), [courses]);
  const [results, setResults] = useState<{ forCourses: readonly AppCourse[]; entries: Entry[]; failed: number }>();
  const [session, setSession] = useState(false);
  const [attempt, retry] = useReducer((n) => n + 1, 0);
  const [, refresh] = useReducer((n) => n + 1, 0);
  const sessionHeading = useRef<HTMLHeadingElement>(null);
  const focusReturn = useRef(false);
  const reviewTitle = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let active = true;
    void Promise.allSettled(planned.map(async (course) => ({ course, learning: await openPlannedLearning(course, course.plan) }))).then((list) => {
      if (!active) return;
      const entries = list.flatMap((item) => item.status === "fulfilled" ? [item.value] : []);
      setResults({ forCourses: planned, entries, failed: list.length - entries.length });
    });
    return () => { active = false; };
  }, [planned, attempt]);

  useEffect(() => {
    if (!results) return;
    const unsubscribes = results.entries.map(({ learning }) => learning.subscribe(refresh));
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 30_000);
    return () => {
      unsubscribes.forEach((stop) => stop());
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    };
  }, [results]);

  useEffect(() => {
    if (session) sessionHeading.current?.focus();
    else if (focusReturn.current) reviewTitle.current?.focus();
    focusReturn.current = false;
  }, [session]);

  const current = results?.forCourses === planned;
  const entries = current ? results.entries : [];
  const byCourse = new Map(entries.map((entry) => [entry.course.id, entry]));
  const cards = entries.flatMap(({ learning }) => learning.getSnapshot().cards);
  const queue = collectTodayQueue(cards, new Set(byCourse.keys()), new Date());
  const dueByCourse = new Map<string, number>();
  for (const { courseId } of queue) dueByCourse.set(courseId, (dueByCourse.get(courseId) ?? 0) + 1);
  const reviewCourses = entries.filter(({ course }) => dueByCourse.has(course.id));
  const ownerByCard = new Map(cards.map((card) => [card.id, byCourse.get(card.courseId)?.learning]));
  function owner(id: string) {
    const engine = ownerByCard.get(id);
    if (!engine) throw new Error("Курс этой карточки больше недоступен.");
    return engine;
  }

  const remembered = readTodayLesson();
  const rememberedCourse = remembered ? byCourse.get(remembered.courseId) : undefined;
  const rememberedTopic = rememberedCourse?.learning.getRoadmap()
    .flatMap((module) => module.lessons).find((lesson) => lesson.id === remembered?.lessonId);
  const preferred = entries.find((entry) => entry.course.id === selected && entry.learning.getNextLesson())
    ?? entries.find((entry) => entry.learning.getNextLesson());
  const resumeCourse = rememberedTopic ? rememberedCourse : preferred;
  const resumeTopic = rememberedTopic ?? preferred?.learning.getNextLesson();

  if (planned.length && !current) {
    return <p role="status" className="panel text-sm text-muted">Собираем уроки и карточки по твоим курсам…</p>;
  }
  if (session && current) return (
    <section className="space-y-(--space-12)" aria-labelledby="today-session-title">
      <h2 id="today-session-title" ref={sessionHeading} tabIndex={-1} className="text-xl font-semibold">Быстрое повторение по всем курсам</h2>
      <FlashcardReviewPage queue={queue} quick scope={{
        preview: (id, now) => owner(id).previewReview(id, now),
        rate: (id, rating) => owner(id).reviewCard(id, rating),
        roadmap: (card) => byCourse.get(card.courseId)?.learning.getRoadmap() ?? [],
        courseTitle: (card) => byCourse.get(card.courseId)?.course.title ?? "Курс недоступен",
        openLesson: ({ courseId, lessonId }) => { if (byCourse.has(courseId) && lessonId) resume({ courseId, lessonId }); },
        close: () => { focusReturn.current = true; setSession(false); },
      }} />
    </section>
  );

  return (
    <div className="space-y-(--space-12)">
      <p className="today-date text-muted">{dateFormat.format(new Date())}</p>
      <div className="today-grid">
        <section className="panel today-item motion-enter-surface" aria-labelledby="today-lesson-title">
          <img width={100} src={books} alt="" />
          <p className="study-eyebrow"><BookOpen aria-hidden="true" />{rememberedTopic ? "Продолжить чтение" : "Учёба"}</p>
          <h2 id="today-lesson-title" className="text-xl font-semibold wrap-anywhere">{resumeTopic?.title ?? "Открой курс для занятий"}</h2>
          {resumeTopic && resumeCourse ? (
            <>
              <p className="text-sm text-muted wrap-anywhere">{resumeCourse.course.title}</p>
              <Button type="button" onClick={() => resume({ courseId: resumeCourse.course.id, lessonId: resumeTopic.id })}>
                Открыть урок <ArrowRight aria-hidden="true" />
              </Button>
            </>
          ) : <Button asChild><a href="#/courses">К моим курсам <ArrowRight aria-hidden="true" /></a></Button>}
        </section>
        <section className="panel today-item motion-enter-surface" aria-labelledby="today-review-title">
          <img width={100} src={molecule} alt="" />
          <p className="study-eyebrow text-tertiary"><Repeat aria-hidden="true" />Интервальное повторение</p>
          <h2 id="today-review-title" ref={reviewTitle} tabIndex={-1} className="text-xl font-semibold">
            {queue.length ? `${cardLabel(queue.length)} к повторению` : "На сегодня карточек нет"}
          </h2>
          {queue.length > 0 ? (
            <>
              <p className="text-sm text-muted">До {QUICK_REVIEW_LIMIT} карточек по сроку повторения, без переключения между курсами.</p>
              <Button type="button" onClick={() => setSession(true)}>Быстрые 5 <ArrowRight aria-hidden="true" /></Button>
            </>
          ) : <p className="text-sm text-muted">Здесь появятся карточки, когда подойдёт срок повторения.</p>}
        </section>
      </div>
      {reviewCourses.length > 1 && (
        <section className="panel space-y-(--space-6)" aria-labelledby="today-courses-title">
          <h2 id="today-courses-title" className="font-semibold">К повторению по курсам</h2>
          <ul className="divide-y divide-line">
            {reviewCourses.map(({ course }) => (
              <li key={course.id} className="flex flex-wrap items-baseline justify-between gap-(--space-6) py-(--space-6) text-sm">
                <span className="min-w-0 wrap-anywhere">{course.title}</span>
                <span className="text-muted tabular-nums">{cardLabel(dueByCourse.get(course.id) ?? 0)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {Boolean(results?.failed) && (
        <div className="panel flex flex-wrap items-center gap-(--space-12)">
          <p className="text-sm text-muted" role="status">Не удалось прочитать прогресс по некоторым курсам.</p>
          <Button type="button" variant="outline" onClick={() => { setResults(undefined); retry(); }}>Повторить</Button>
        </div>
      )}
    </div>
  );
}
