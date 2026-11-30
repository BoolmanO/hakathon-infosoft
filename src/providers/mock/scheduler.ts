import { createEmptyCard, fsrs, generatorParameters, type Card, type CardInput } from "ts-fsrs";
import type { ReviewRating, ReviewSchedule } from "../types";

const scheduler = fsrs(
  generatorParameters({
    enable_fuzz: false,
    enable_short_term: true,
    learning_steps: ["25m", "1d"],
    relearning_steps: ["25m"],
  }),
);

function scheduleFromCard(card: Card): ReviewSchedule {
  const MS_PER_DAY = 86_400_000;
  const elapsedDays = card.last_review
    ? Math.max(0, Math.floor((card.due.getTime() - card.last_review.getTime()) / MS_PER_DAY))
    : 0;
  return {
    dueAt: card.due.toISOString(),
    lastReviewAt: card.last_review?.toISOString() ?? null,
    stability: card.stability,
    difficulty: card.difficulty,
    elapsedDays,
    scheduledDays: card.scheduled_days,
    learningSteps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
  };
}

function schedulerInput(schedule: ReviewSchedule): CardInput {
  // В ts-fsrs 6 поле elapsed_days убрано из карточки: планировщик считает его сам по last_review.
  return {
    due: schedule.dueAt,
    last_review: schedule.lastReviewAt,
    stability: schedule.stability,
    difficulty: schedule.difficulty,
    scheduled_days: schedule.scheduledDays,
    learning_steps: schedule.learningSteps,
    reps: schedule.reps,
    lapses: schedule.lapses,
    state: schedule.state,
  };
}


export function newSchedule(now: Date) {
  return scheduleFromCard(createEmptyCard(now));
}

export function nextSchedule(schedule: ReviewSchedule, rating: ReviewRating, now: Date) {
  return scheduleFromCard(scheduler.next(schedulerInput(schedule), now, rating).card);
}

export function previewSchedule(schedule: ReviewSchedule, now: Date) {
  const preview = scheduler.repeat(schedulerInput(schedule), now);
  return ([1, 2, 3, 4] as const).map((rating) => ({
    rating,
    dueAt: preview[rating].card.due.toISOString(),
    scheduledDays: preview[rating].card.scheduled_days,
  }));
}
