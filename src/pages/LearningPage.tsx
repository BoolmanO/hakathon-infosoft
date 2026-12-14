import ArrowRight from "lucide-react/icons/arrow-right";
import BookOpen from "lucide-react/icons/book-open";
import Check from "lucide-react/icons/check";
import ChevronRight from "lucide-react/icons/chevron-right";
import Layers from "lucide-react/icons/layers";
import Repeat from "lucide-react/icons/repeat";
import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { CourseInfo, LearningAction, LessonTopic, RoadmapModule } from "@/providers/types";
import "./study.css";

export function LearningPage({
  course, lesson, module, examModule, action, lessonsTotal, lessonsAccepted, cardsDue,
}: {
  course: CourseInfo;
  lesson: LessonTopic | null;
  module?: RoadmapModule;
  examModule?: RoadmapModule;
  action: LearningAction | null;
  lessonsTotal: number;
  lessonsAccepted: number;
  cardsDue: string | null;
}): ReactElement {
  const title = examModule ? examModule.title
    : lesson?.title ?? (lessonsTotal ? "Все уроки пройдены" : "В курсе пока нет уроков");
  const progress = lessonsTotal ? Math.round(100 * lessonsAccepted / lessonsTotal) : 0;
  const lessonIndex = module?.lessons.findIndex(({ id }) => id === lesson?.id) ?? -1;

  return (
    <div className="study-dashboard">
      <section className="panel study-hero motion-enter-surface" aria-labelledby="next-lesson">
        <svg className="study-hero-art" viewBox="0 0 300 210" fill="none" aria-hidden="true">
          <g stroke="currentColor" vectorEffect="non-scaling-stroke">
            <g className="study-art-grid">
              <path d="M37 179H269M50 156H279M60 132H285M68 109H290M75 85H283M88 61H275M100 37H266" />
              <path d="M60 193L117 25M97 193L147 25M135 193L177 25M173 193L207 25M211 193L237 25M249 193L267 25" />
            </g>
            <g className="study-art-outline">
              <path d="M137 60L189 42L237 73L242 126L210 161L154 170L120 136L119 94Z" />
              <path d="M145 70L189 54L226 79L231 122L204 150L158 158L131 132L130 97Z" />
              <path d="M105 75H96V84M239 34H251V46M69 147H58V158M255 161H267V149" />
            </g>
            <path className="study-art-line study-art-trace" pathLength={1} d="M72 164L134 131L179 143L226 66L267 47" strokeWidth="1.75" strokeLinejoin="miter" />
          </g>
          <g className="study-art-line" fill="currentColor">
            <path d="M72 160L76 164L72 168L68 164ZM134 126L139 131L134 136L129 131ZM179 139L183 143L179 147L175 143Z" />
          </g>
          <g className="study-art-point" fill="currentColor">
            <path d="M226 61L231 66L226 71L221 66ZM267 43L271 47L267 51L263 47Z" />
          </g>
        </svg>
        <div className="study-hero-content">
          <p className="study-eyebrow"><BookOpen aria-hidden="true" />{course.title}</p>
          <div className="study-next">
            <p className="study-chip">{examModule ? "Следующая контрольная" : lesson ? "Следующий урок" : "Статус курса"}</p>
            {lessonIndex >= 0 && !examModule && module && <span>Урок {lessonIndex + 1} из {module.lessons.length} в модуле</span>}
          </div>
          <h2 id="next-lesson">{title}</h2>
          {lesson?.summary && !examModule && <p className="study-hero-summary">{lesson.summary}</p>}
          <div className="study-actions">
            {action && <Button asChild><a href={action.href}><span>{action.label}</span><ArrowRight aria-hidden="true" /></a></Button>}
            <Button asChild variant={action ? "outline" : "default"}><a href="#/roadmap">Карта курса</a></Button>
          </div>
        </div>
      </section>

      <div className="study-lower">
        {module && module.lessons.length > 0 && (
          <section className="panel study-module" aria-labelledby="learning-module">
            <p className="study-eyebrow"><Layers aria-hidden="true" />Темы модуля</p>
            <h2 id="learning-module">{module.title}</h2>
            <ul className="study-lesson-list">
              {module.lessons.map(({ id, title, status }, index) => {
                const next = !examModule && lesson?.id === id;
                const label = next ? "Дальше по плану"
                  : status === "COMPLETED" ? "Пройден" : status === "SKIPPED_BY_DIAGNOSTIC" ? "Зачтён диагностикой" : null;
                return (
                  <li key={id}>
                    <a className="study-lesson-link" data-next={next || undefined} href={`#/lesson/${id}`}>
                      <span className="study-lesson-marker" aria-hidden="true">{status === "AVAILABLE" ? String(index + 1).padStart(2, "0") : <Check />}</span>
                      <span className="study-lesson-name">
                        {title}{label && <small>{label}</small>}
                      </span>
                      <ChevronRight className="study-arrow" aria-hidden="true" />
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <div className="study-metrics">
          {lessonsTotal > 0 && (
            <section className="panel study-metric" aria-labelledby="course-progress">
              <h2 id="course-progress">Прогресс курса</h2>
              <p className="study-metric-number">{progress}<span>%</span></p>
              <Progress value={progress} aria-labelledby="course-progress" aria-valuetext={`Зачтено ${lessonsAccepted} из ${lessonsTotal} уроков`} />
              <p className="study-note">Зачтено {lessonsAccepted} из {lessonsTotal} уроков</p>
            </section>
          )}
          <section className="panel study-metric study-metric-review" aria-labelledby="learning-review">
            <h2 id="learning-review"><Repeat aria-hidden="true" />Повторение</h2>
            <p className="study-metric-review-text">{cardsDue ?? "На сегодня всё"}</p>
            <p className="study-note">{cardsDue ? "Готовы к повторению" : "Нет карточек, срок которых наступил"}</p>
            <a className="study-inline-link" href="#/review">
              <span>{cardsDue ? "Начать повторение" : "Открыть карточки"}</span><ArrowRight aria-hidden="true" />
            </a>
          </section>
        </div>
      </div>
    </div>
  );
}
