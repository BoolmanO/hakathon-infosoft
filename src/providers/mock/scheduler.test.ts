import { describe, expect, it } from "vitest";
import { newSchedule, nextSchedule, previewSchedule } from "./scheduler";

const NOW = new Date("2026-01-01T00:00:00.000Z");

/** Карточка, которая уже прошла первую ступень обучения. */
const graduated = () => nextSchedule(newSchedule(NOW), 3, NOW);

describe("newSchedule", () => {
  it("создаёт карточку, готовую к повторению сразу", () => {
    const schedule = newSchedule(NOW);

    expect(schedule.dueAt).toBe(NOW.toISOString());
    expect(schedule.state).toBe(0);
    expect(schedule.reps).toBe(0);
    expect(schedule.lapses).toBe(0);
    expect(schedule.stability).toBe(0);
    expect(schedule.difficulty).toBe(0);
    expect(schedule.lastReviewAt).toBeNull();
  });
});

describe("nextSchedule", () => {
  it("«Снова» не отправляет карточку в далёкое будущее", () => {
    const start = nextSchedule(newSchedule(NOW), 3, NOW);
    const again = nextSchedule(start, 1, NOW);

    // Главное свойство: провал не откладывает надолго, а возвращает скоро.
    const minutes = (Date.parse(again.dueAt) - NOW.getTime()) / 60_000;
    expect(minutes).toBeGreaterThan(0);
    expect(minutes).toBeLessThanOrEqual(1440);
    expect(again.lapses).toBeGreaterThanOrEqual(1);
    expect(again.lastReviewAt).toBe(NOW.toISOString());
  });

  it("свежая карточка после «Снова» остаётся в обучении и не уходит в далёкое будущее", () => {
    const again = nextSchedule(newSchedule(NOW), 1, NOW);

    const minutes = (Date.parse(again.dueAt) - NOW.getTime()) / 60_000;
    expect(minutes).toBe(25);
    expect(again.state).toBe(1);
    expect(again.scheduledDays).toBe(0);
  });

  it("оценки расходятся по интервалам: Снова < Трудно < Хорошо < Легко", () => {
    const base = graduated();
    const at = new Date("2026-01-02T00:00:00.000Z");

    const dues = ([1, 2, 3, 4] as const).map((rating) =>
      Date.parse(nextSchedule(base, rating, at).dueAt),
    );

    expect(dues[0]).toBeLessThan(dues[1]);
    expect(dues[1]).toBeLessThan(dues[2]);
    expect(dues[2]).toBeLessThan(dues[3]);
  });

  it("«Снова» на зрелой карточке увеличивает lapses", () => {
    const base = graduated();
    const before = base.lapses;

    const failed = nextSchedule(base, 1, new Date("2026-01-02T00:00:00.000Z"));

    expect(failed.lapses).toBe(before + 1);
  });

  it("всегда возвращает валидную ISO-дату для сортировки в SQLite", () => {
    const result = nextSchedule(graduated(), 3, NOW);

    expect(result.dueAt).toBe(new Date(result.dueAt).toISOString());
  });

  it("ставит lastReviewAt в момент оценки, а не в момент срока", () => {
    const at = new Date("2026-01-05T12:00:00.000Z");
    const result = nextSchedule(graduated(), 3, at);

    expect(result.lastReviewAt).toBe(at.toISOString());
  });
});

describe("previewSchedule", () => {
  it("возвращает по одному варианту на каждую из четырёх оценок", () => {
    const preview = previewSchedule(newSchedule(NOW), NOW);

    expect(preview.map(({ rating }) => rating)).toEqual([1, 2, 3, 4]);
  });

  it("не меняет исходное расписание", () => {
    const schedule = graduated();
    const snapshot = { ...schedule };

    previewSchedule(schedule, new Date("2026-01-02T00:00:00.000Z"));

    expect(schedule).toEqual(snapshot);
  });

  it("обещает те же сроки, которые затем выдаёт nextSchedule", () => {
    const schedule = graduated();
    const at = new Date("2026-01-02T00:00:00.000Z");

    const preview = previewSchedule(schedule, at);
    const applied = ([1, 2, 3, 4] as const).map((rating) => nextSchedule(schedule, rating, at));

    expect(preview.map(({ dueAt }) => dueAt)).toEqual(applied.map(({ dueAt }) => dueAt));
  });
});
