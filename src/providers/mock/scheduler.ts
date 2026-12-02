import { createEmptyCard, fsrs, generatorParameters, type Card, type CardInput } from "ts-fsrs";
import type { ReviewRating, ReviewSchedule } from "../types";

const MS_PER_DAY = 86_400_000;

export const LEVEL_INTERVALS = [1, 4, 12, 30, 60, 120, 240, 365] as const;
export const EASY_STREAK_TO_LEVEL_UP = 3;

const scheduler = fsrs(
  generatorParameters({
    enable_fuzz: false,
    enable_short_term: true,
    learning_steps: ["15m", "12h"],
    relearning_steps: ["15m"],
  }),
);

export function clampLevel(level: number | undefined): number {
  if (!Number.isFinite(level)) return 0;
  return Math.max(0, Math.min(LEVEL_INTERVALS.length - 1, Math.floor(level ?? 0)));
}

export function clampStreak(streak: number | undefined): number {
  if (!Number.isFinite(streak)) return 0;
  return Math.max(0, Math.min(EASY_STREAK_TO_LEVEL_UP, Math.floor(streak ?? 0)));
}

export function formatLevelInterval(level: number): string {
  const days = LEVEL_INTERVALS[clampLevel(level)];
  return days === 1 ? "1 день" : `${days} дн.`;
}

function nextProgress(schedule: ReviewSchedule, rating: ReviewRating): { level: number; easyStreak: number } {
  const currentLevel = clampLevel(schedule.level);
  const currentStreak = clampStreak(schedule.easyStreak);

  if (rating === 4) {
    const nextStreak = currentStreak + 1;
    if (nextStreak >= EASY_STREAK_TO_LEVEL_UP) {
      return {
        level: Math.min(LEVEL_INTERVALS.length - 1, currentLevel + 1),
        easyStreak: 0,
      };
    }
    return { level: currentLevel, easyStreak: nextStreak };
  }

  return {
    level: rating === 1 ? Math.max(0, currentLevel - 1) : currentLevel,
    easyStreak: 0,
  };
}

function scheduleFromCard(card: Card, progress: { level: number; easyStreak: number }, elapsedDays = 0): ReviewSchedule {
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
    level: progress.level,
    easyStreak: progress.easyStreak,
  };
}

function schedulerInput(schedule: ReviewSchedule): CardInput {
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

export function newSchedule(now: Date): ReviewSchedule {
  return scheduleFromCard(createEmptyCard(now), { level: 0, easyStreak: 0 });
}

function applyInitialEasyCap(card: Card, schedule: ReviewSchedule, rating: ReviewRating, now: Date): Card {
  if (rating === 4 && schedule.reps === 0) {
    return {
      ...card,
      due: new Date(now.getTime() + 2 * MS_PER_DAY),
      scheduled_days: 2,
    };
  }
  return card;
}

export function nextSchedule(schedule: ReviewSchedule, rating: ReviewRating, now: Date): ReviewSchedule {
  const progress = nextProgress(schedule, rating);
  const rawCard = scheduler.next(schedulerInput(schedule), now, rating).card;
  const card = applyInitialEasyCap(rawCard, schedule, rating, now);
  const elapsedDays = schedule.lastReviewAt
    ? Math.max(0, Math.floor((now.getTime() - Date.parse(schedule.lastReviewAt)) / MS_PER_DAY))
    : 0;
  return scheduleFromCard(card, progress, elapsedDays);
}

export function previewSchedule(schedule: ReviewSchedule, now: Date) {
  const preview = scheduler.repeat(schedulerInput(schedule), now);
  return ([1, 2, 3, 4] as const).map((rating) => {
    const card = applyInitialEasyCap(preview[rating].card, schedule, rating, now);
    return {
      rating,
      dueAt: card.due.toISOString(),
      scheduledDays: card.scheduled_days,
    };
  });
}
