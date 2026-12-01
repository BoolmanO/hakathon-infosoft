import { OwlMascot } from "@/components/OwlMascot";

/**
 * Стартовый экран Kerno.
 * Талисман — сова в позе «объясняет»; композиция вертикальная, экран без прокрутки.
 */
export function WelcomeScreen({ onStart }: { onStart: () => void }) {
  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-canvas text-ink">
      <header className="shrink-0 px-6 pt-5 sm:px-10 sm:pt-7">
        <a
          href="#/"
          aria-label="kerno"
          className="text-[1.05rem] font-semibold tracking-[-0.02em] lowercase text-ink"
          style={{ fontFamily: '"Bahnschrift", "Segoe UI", sans-serif' }}
        >
          kerno
        </a>
      </header>

      <main className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 py-4 text-center">
        <div
          className="relative shrink-0 select-none"
          style={{ height: "clamp(180px, 38vh, 320px)" }}
        >
          <OwlMascot pose="explains" className="block h-full w-auto drop-shadow-sm" />
        </div>

        <p className="mt-5 text-[0.68rem] font-medium tracking-[0.16em] text-muted uppercase">
          Персональный помощник в учёбе
        </p>

        <h1 className="mt-2 max-w-[15ch] text-[1.7rem] leading-[1.1] font-semibold tracking-[-0.03em] text-balance sm:text-[2rem]">
          Учись спокойно. Понимай глубже.
        </h1>

        <p className="mt-3 max-w-[40ch] text-[0.85rem] leading-relaxed text-muted">
          Разложу сложную тему на понятные шаги и помогу довести её до конца — в удобном для тебя темпе.
        </p>

        <button
          type="button"
          onClick={onStart}
          className="mt-6 inline-flex shrink-0 items-center gap-2.5 rounded-lg bg-primary px-7 py-3 text-[0.92rem] font-medium whitespace-nowrap text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Начать обучение
          <svg
            viewBox="0 0 24 24"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      </main>

      <footer className="shrink-0 px-6 pb-5 text-center sm:pb-6">
        <p className="text-[0.7rem] text-muted">Бесплатно · без рекламы · прогресс хранится на устройстве</p>
      </footer>
    </div>
  );
}
