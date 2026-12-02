import { createEmptyCard, fsrs, generatorParameters, type Card, type CardInput } from "ts-fsrs";
import type { ReviewRating, ReviewSchedule } from "../types";

const scheduler = fsrs(
  generatorParameters({
    enable_fuzz: false,
    enable_short_term: true,
    learning_steps: ["1m", "10m"],
    relearning_steps: ["10m"],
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

/** Минимальный шаг между соседними оценками: минута в минутной шкале, день в дневной. */
function stepMs(dueMs: number, nowMs: number): number {
  return dueMs - nowMs < MS_PER_DAY ? 60_000 : MS_PER_DAY;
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

/** Результат одной оценки: срок, ступень, серия и карточка планировщика. */
export interface RatingOutcome {
  rating: ReviewRating;
  card: Card;
  dueAt: string;
  scheduledDays: number;
  level: number;
  easyStreak: number;
}

export const ALL_RATINGS = [1, 2, 3, 4] as const satisfies readonly ReviewRating[];

/**
 * Единственный источник правды для сроков всех четырёх оценок.
 * И кнопки (previewSchedule), и фактическая оценка (nextSchedule) берут значения отсюда,
 * поэтому подпись на кнопке всегда совпадает с итоговым сроком.
 */
export function computeAllRatings(
  schedule: ReviewSchedule,
  now: Date,
): Record<ReviewRating, RatingOutcome> {
  const level = clampLevel(schedule.level);
  const streak = clampStreak(schedule.easyStreak);
  const nowMs = now.getTime();
  const ceilingMs = nowMs + levelIntervalDays(level) * MS_PER_DAY;
  const ready = schedulerInput(schedule);

  const raw = {} as Record<ReviewRating, RatingOutcome>;

  for (const rating of ALL_RATINGS) {
    const base = scheduler.next(ready, now, rating).card;
    const isEasy = rating === 4;

    // «Легко» копит серию; на третьем подряд серия сбрасывается и ступень растёт.
    const nextStreak = isEasy ? streak + 1 : 0;
    const levelsUp = isEasy && nextStreak >= EASY_STREAK_TO_LEVEL_UP;
    const nextLevel = levelsUp ? Math.min(level + 1, MAX_LEVEL) : level;
    const intervalDays = levelIntervalDays(nextLevel);

    let dueMs: number;
    if (isEasy) {
      // Новая карточка стартует с интервала первой ступени (1 день), а не с сырого значения FSRS.
      dueMs = nowMs + intervalDays * MS_PER_DAY;
    } else {
      const baseMs = base.due.getTime();
      // Слабая оценка не откладывает карточку дальше интервала текущей ступени.
      dueMs = Number.isFinite(baseMs) ? Math.min(baseMs, ceilingMs) : ceilingMs;
      dueMs = Math.max(dueMs, nowMs + 60_000);
    }

    raw[rating] = {
      rating,
      card: base,
      dueAt: new Date(dueMs).toISOString(),
      scheduledDays: Math.round((dueMs - nowMs) / MS_PER_DAY),
      level: nextLevel,
      easyStreak: levelsUp ? 0 : nextStreak,
    };
  }

  // Строгая монотонность: Снова < Трудно < Хорошо < Легко, минимум на шаг.
  // Нужна, чтобы соседние кнопки никогда не показывали одинаковое время.
  for (let index = 1; index < ALL_RATINGS.length; index += 1) {
    const prev = raw[ALL_RATINGS[index - 1]];
    const current = raw[ALL_RATINGS[index]];
    const prevMs = Date.parse(prev.dueAt);
    const currentMs = Date.parse(current.dueAt);
    if (currentMs > prevMs) continue;

    const bumped = prevMs + stepMs(prevMs, nowMs);
    raw[current.rating] = {
      ...current,
      dueAt: new Date(bumped).toISOString(),
      scheduledDays: Math.round((bumped - nowMs) / MS_PER_DAY),
    };
  }

  return raw;
}

function outcomeToSchedule(outcome: RatingOutcome): ReviewSchedule {
  return {
    ...scheduleFromCard(outcome.card, outcome.level, outcome.easyStreak),
    dueAt: outcome.dueAt,
    scheduledDays: outcome.scheduledDays,
  };
}

export function newSchedule(now: Date): ReviewSchedule {
  return scheduleFromCard(createEmptyCard(now), 0, 0);
}

export function nextSchedule(schedule: ReviewSchedule, rating: ReviewRating, now: Date): ReviewSchedule {
  return outcomeToSchedule(computeAllRatings(schedule, now)[rating]);
}

export function previewSchedule(schedule: ReviewSchedule, now: Date) {
  const all = computeAllRatings(schedule, now);
  return ALL_RATINGS.map((rating) => ({
    rating,
    dueAt: all[rating].dueAt,
    scheduledDays: all[rating].scheduledDays,
    level: all[rating].level,
    easyStreak: all[rating].easyStreak,
  }));
}