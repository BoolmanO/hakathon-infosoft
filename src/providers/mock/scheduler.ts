import { createEmptyCard, fsrs, generatorParameters, type Card, type CardInput } from "ts-fsrs";
import type { ReviewRating, ReviewSchedule } from "../types";

const scheduler = fsrs(
  generatorParameters({
    enable_fuzz: false,
    enable_short_term: true,
    learning_steps: ["1m", "5m", "10m"],
    relearning_steps: ["1m"],
  }),
);

const MS_PER_DAY = 86_400_000;

/**
 * Ступени интервалов в днях: 1 день → 4 дня → 12 дней → 35 дней →
 * 4 месяца → 1 год → 3 года → 10 лет.
 * Карточки не удаляются: идеальное знание просто растягивает интервал.
 */
export const LEVEL_INTERVALS = [1, 4, 12, 35, 120, 365, 1095, 3650] as const;

/** Сколько оценок «Легко» подряд нужно, чтобы подняться на следующую ступень. */
export const EASY_STREAK_TO_LEVEL_UP = 3;

export const MAX_LEVEL = LEVEL_INTERVALS.length - 1;

export function clampLevel(level: number | undefined): number {
  if (!Number.isFinite(level)) return 0;
  return Math.min(Math.max(Math.trunc(level as number), 0), MAX_LEVEL);
}

export function clampStreak(streak: number | undefined): number {
  if (!Number.isFinite(streak)) return 0;
  return Math.max(Math.trunc(streak as number), 0);
}

/** Длина интервала текущей ступени в днях. */
export function levelIntervalDays(level: number): number {
  return LEVEL_INTERVALS[clampLevel(level)];
}

function scheduleFromCard(card: Card, level: number, easyStreak: number): ReviewSchedule {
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
    level: clampLevel(level),
    easyStreak: clampStreak(easyStreak),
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
  return scheduleFromCard(createEmptyCard(now), 0, 0);
}

export function nextSchedule(schedule: ReviewSchedule, rating: ReviewRating, now: Date): ReviewSchedule {
  const base = scheduler.next(schedulerInput(schedule), now, rating).card;
  const level = clampLevel(schedule.level);
  const streak = clampStreak(schedule.easyStreak);

  if (rating === 4) {
    // «Легко» копит серию; на третьем подряд серия сбрасывается и ступень растёт.
    const nextStreak = streak + 1;
    const levelsUp = nextStreak >= EASY_STREAK_TO_LEVEL_UP;
    const nextLevel = levelsUp ? Math.min(level + 1, MAX_LEVEL) : level;
    const days = levelIntervalDays(nextLevel);
    return {
      ...scheduleFromCard(base, nextLevel, levelsUp ? 0 : nextStreak),
      dueAt: new Date(now.getTime() + days * MS_PER_DAY).toISOString(),
      scheduledDays: days,
    };
  }

  // Любая другая оценка обнуляет серию, но ступень не откатывает:
  // материал уже был выучен, повторение лишь напоминает.
  const fsrs = scheduleFromCard(base, level, 0);
  const ceiling = now.getTime() + levelIntervalDays(level) * MS_PER_DAY;
  const dueMs = Date.parse(fsrs.dueAt);
  if (!Number.isFinite(dueMs) || dueMs > ceiling) {
    return { ...fsrs, dueAt: new Date(ceiling).toISOString(), scheduledDays: levelIntervalDays(level) };
  }
  return fsrs;
}

export function previewSchedule(schedule: ReviewSchedule, now: Date) {
  return ([1, 2, 3, 4] as const).map((rating) => {
    const next = nextSchedule(schedule, rating, now);
    return {
      rating,
      dueAt: next.dueAt,
      scheduledDays: next.scheduledDays,
      level: next.level,
      easyStreak: next.easyStreak,
    };
  });
}