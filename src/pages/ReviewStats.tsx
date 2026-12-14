import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { useLearning } from "@/providers/learning";
import "./study.css";

const FORECAST_DAYS = 14;
const HISTORY_DAYS = 14;

const dayLabel = new Intl.DateTimeFormat("ru", { day: "numeric", month: "short" });
const weekdayLabel = new Intl.DateTimeFormat("ru", { weekday: "short" });

function startOfDay(value: Date) {
  const copy = new Date(value);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function shiftDay(day: Date, offset: number) {
  const shifted = new Date(day);
  shifted.setDate(shifted.getDate() + offset);
  return shifted;
}

function dayKey(value: Date | number) {
  const date = typeof value === "number" ? new Date(value) : value;
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

const forecastConfig = {
  cards: { label: "Карточки", color: "var(--color-tertiary)" },
} satisfies ChartConfig;

const historyConfig = {
  reviews: { label: "Повторения", color: "var(--color-tertiary)" },
} satisfies ChartConfig;

function ChartData({ points, label }: { points: { label: string; value: number }[]; label: string }) {
  return (
    <details className="study-forecast border-t border-line pt-(--space-6) text-sm">
      <summary className="cursor-pointer font-medium">Данные таблицей</summary>
      <table className="mt-(--space-6)">
        <thead><tr><th scope="col">Дата</th><th scope="col">{label}</th></tr></thead>
        <tbody className="divide-y divide-line">
          {points.map(({label: day, value}) => <tr key={day}><td>{day}</td><td>{value}</td></tr>)}
        </tbody>
      </table>
    </details>
  );
}

function StatTile({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <Card className="min-w-0 gap-1 wrap-anywhere">
      <CardDescription>{label}</CardDescription>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </Card>
  );
}

export function ReviewStats({ now }: { now: Date }) {
  const learning = useLearning();
  const { cards, reviews } = learning.getSnapshot();

  const { total, dueNow, overdue, doneToday } = useMemo(() => {
    const today = startOfDay(now);
    const todayStart = today.getTime();
    const tomorrowStart = shiftDay(today, 1).getTime();

    const overdueCount = cards.filter(({ schedule }) => Date.parse(schedule.dueAt) < todayStart).length;
    const doneTodayCount = reviews.filter(({ reviewedAt }) => {
      const at = Date.parse(reviewedAt);
      return at >= todayStart && at < tomorrowStart;
    }).length;

    return {
      total: cards.length,
      dueNow: learning.listDueCards(now).length,
      overdue: overdueCount,
      doneToday: doneTodayCount,
    };
  }, [cards, reviews, learning, now]);

  const forecast = useMemo(() => {
    const todayStart = startOfDay(now);
    const buckets = new Map<string, number>();

    for (let index = 0; index < FORECAST_DAYS; index += 1) {
      buckets.set(dayKey(shiftDay(todayStart, index)), 0);
    }

    for (const { schedule } of cards) {
      const dueAt = Date.parse(schedule.dueAt);
      // Просроченные карточки попадают в «сегодня», а не исчезают из прогноза.
      const key = dueAt < todayStart.getTime() ? dayKey(todayStart) : dayKey(new Date(dueAt));
      if (buckets.has(key)) buckets.set(key, buckets.get(key)! + 1);
    }

    return [...buckets].map(([key, count], index) => {
      const date = shiftDay(todayStart, index);
      return {
        key,
        label: index === 0 ? "сегодня" : dayLabel.format(date),
        weekday: weekdayLabel.format(date),
        cards: count,
      };
    });
  }, [cards, now]);

  const history = useMemo(() => {
    const todayStart = startOfDay(now);
    const buckets = new Map<string, number>();

    for (let index = HISTORY_DAYS - 1; index >= 0; index -= 1) {
      buckets.set(dayKey(shiftDay(todayStart, -index)), 0);
    }

    for (const { reviewedAt } of reviews) {
      const key = dayKey(Date.parse(reviewedAt));
      if (buckets.has(key)) buckets.set(key, buckets.get(key)! + 1);
    }

    return [...buckets].map(([key, count]) => {
      const [year, month, day] = key.split("-").map(Number);
      return {
        key,
        label: dayLabel.format(new Date(year, month - 1, day)),
        reviews: count,
      };
    });
  }, [reviews, now]);

  const busyDay = forecast.reduce((best, day) => (day.cards > best.cards ? day : best), forecast[0]);

  return (
    <div className="space-y-3 min-w-0">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2">
        <StatTile label="Всего карточек" value={total} />
        <StatTile label="К повторению сейчас" value={dueNow} hint="по сроку" />
        <StatTile label="Просрочено" value={overdue} hint={overdue > 0 ? "лучше разобрать" : "нет"} />
        <StatTile label="Повторено сегодня" value={doneToday} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Карточки по дням</CardTitle>
          <CardDescription>
            Расписание на {FORECAST_DAYS} дней вперёд
            {busyDay?.cards ? ` · самый плотный день: ${busyDay.label}, ${busyDay.cards}` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={forecastConfig} className="h-56 w-full">
            <BarChart data={forecast} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--color-line)" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" />
              <YAxis
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
                width={32}
                domain={[0, (dataMax: number) => Math.max(4, Math.ceil(dataMax))]}
              />
              <ChartTooltip />
              <Bar
                dataKey="cards"
                fill="var(--color-cards)"
                activeBar={{ fill: "var(--color-tertiary)" }}
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
                isAnimationActive={false}
              />
            </BarChart>
          </ChartContainer>
        </CardContent>
        <ChartData points={forecast.map(({ label, cards }) => ({ label, value: cards }))} label="Карточки" />
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Повторения по дням</CardTitle>
          <CardDescription>Сколько карточек оценено за последние {HISTORY_DAYS} дней</CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={historyConfig} className="h-44 w-full">
            <BarChart data={history} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--color-line)" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" />
              <YAxis
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
                width={32}
                domain={[0, (dataMax: number) => Math.max(4, Math.ceil(dataMax))]}
              />
              <ChartTooltip />
              <Bar
                dataKey="reviews"
                fill="var(--color-reviews)"
                activeBar={{ fill: "var(--color-tertiary)" }}
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
                isAnimationActive={false}
              />
            </BarChart>
          </ChartContainer>
        </CardContent>
        <ChartData points={history.map(({ label, reviews }) => ({ label, value: reviews }))} label="Повторы" />
      </Card>
    </div>
  );
}
