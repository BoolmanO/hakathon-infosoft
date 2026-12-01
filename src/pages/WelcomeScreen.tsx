import { useEffect, useRef, useState } from "react";
import mascotUrl from "@/assets/kerno-mascot.png";

/**
 * Координаты глаз на кадре талисмана (в процентах от ширины/высоты картинки).
 * Сняты с растра kerno-mascot.png (570×1046): центры зрачков.
 */
const EYE_LEFT = { x: 19.12, y: 34.03 };
const EYE_RIGHT = { x: 80.53, y: 34.23 };
const EYE_W = 15.6;
const EYE_H = 6.4;

type Props = {
  onStart: () => void;
};

export function WelcomeScreen({ onStart }: Props) {
  const [blink, setBlink] = useState(false);
  const [greeted, setGreeted] = useState(false);
  const [tipVisible, setTipVisible] = useState(false);
  const headRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  // Моргание: нерегулярное, чтобы не выглядело механическим.
  useEffect(() => {
    let timer = 0;
    let inner = 0;
    const schedule = () => {
      const delay = 2600 + Math.random() * 3400;
      timer = window.setTimeout(() => {
        setBlink(true);
        inner = window.setTimeout(() => setBlink(false), 110);
        if (Math.random() < 0.28) {
          window.setTimeout(() => {
            setBlink(true);
            window.setTimeout(() => setBlink(false), 90);
          }, 240);
        }
        schedule();
      }, delay);
    };
    schedule();
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(inner);
    };
  }, []);

  // Приветственный жест и реплика при первом открытии.
  useEffect(() => {
    const greet = window.setTimeout(() => setGreeted(true), 420);
    const tip = window.setTimeout(() => setTipVisible(true), 1150);
    return () => {
      window.clearTimeout(greet);
      window.clearTimeout(tip);
    };
  }, []);

  // Лёгкое движение головы за курсором.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const stage = stageRef.current;
    const head = headRef.current;
    if (!stage || !head) return;

    let frame = 0;
    function onMove(event: PointerEvent) {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const rect = stage!.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height * 0.3;
        const dx = Math.max(-1, Math.min(1, (event.clientX - cx) / (rect.width * 0.9)));
        const dy = Math.max(-1, Math.min(1, (event.clientY - cy) / (rect.height * 0.9)));
        head!.style.transform = `translate3d(${dx * 9}px, ${dy * 7}px, 0) rotate(${dx * 1.6}deg)`;
      });
    }
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  const lidStyle = (eye: { x: number; y: number }) => ({
    left: `${eye.x - EYE_W / 2}%`,
    top: `${eye.y}%`,
    width: `${EYE_W}%`,
    height: `${EYE_H}%`,
  });

  return (
    <div className="relative min-h-dvh bg-canvas text-ink">
      {/* Тёплое пятно за персонажем: глубина без «градиентного героя». */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 hidden w-[46%] lg:block"
        style={{
          background:
            "radial-gradient(closest-side at 58% 46%, color-mix(in oklab, var(--color-primary) 13%, transparent), transparent 72%)",
        }}
      />

      <div className="relative mx-auto flex min-h-dvh w-full max-w-[78rem] flex-col px-6 py-5 sm:px-10 sm:py-6 lg:px-14">
        {/* ── Шапка ───────────────────────────────────────────── */}
        <header className="flex shrink-0 items-center justify-between gap-6">
          <a
            className="shrink-0 text-[1.35rem] leading-none font-semibold tracking-[-0.045em] text-ink transition-opacity hover:opacity-70"
            style={{ fontFamily: '"Bahnschrift", "Segoe UI Variable Display", "Segoe UI", sans-serif' }}
            href="#/"
            aria-label="kerno — на главную"
          >
            kerno
          </a>
          <p className="hidden text-[0.7rem] tracking-[0.14em] text-muted uppercase sm:block">
            Универсальный помощник
          </p>
        </header>

        {/* ── Основное: текст слева, персонаж справа ──────────── */}
        <main className="grid flex-1 items-center gap-10 py-10 lg:grid-cols-12 lg:gap-6 lg:py-0">
          <section className="welcome-copy max-w-[33rem] lg:col-span-5 lg:max-w-none">
            <p className="text-[0.7rem] font-medium tracking-[0.18em] text-muted uppercase">
              Твой персональный помощник
            </p>

            <h1 className="mt-5 text-[2.15rem] leading-[1.05] font-semibold tracking-[-0.035em] text-balance sm:text-[2.65rem] lg:text-[3.05rem]">
              Учиться.
              <br />
              Понимать.
              <br />
              Достигать.
            </h1>

            <p className="mt-6 max-w-[36ch] text-[0.95rem] leading-[1.65] text-muted">
              Привет! Я KERNO. Помогу разобраться в сложных темах, освоить новые
              предметы и сделать обучение понятнее и интереснее.
            </p>

            <button
              type="button"
              onClick={onStart}
              className="mt-8 inline-flex items-center gap-2.5 rounded-lg bg-primary px-5 py-3 text-[0.925rem] font-medium whitespace-nowrap text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Начать обучение
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
                <path
                  d="M4 12h15M13 6l6 6-6 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </section>

          {/* ── Сцена с персонажем ────────────────────────────── */}
          <div
            className="relative flex items-end justify-center lg:col-span-7 lg:justify-end"
            ref={stageRef}
          >
            {/* Облачко с репликой */}
            <div
              aria-hidden={!tipVisible}
              className={`absolute top-[14%] left-0 z-10 hidden max-w-[13rem] rounded-2xl rounded-bl-md border border-line bg-surface px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(36,33,57,0.28)] transition-all duration-500 sm:block lg:top-[18%] ${
                tipVisible ? "translate-y-0 opacity-100" : "translate-y-1.5 opacity-0"
              }`}
            >
              <p className="text-[0.8rem] leading-snug text-ink">С чего начнём?</p>
            </div>

            <div className={`relative ${greeted ? "welcome-greeted" : ""}`}>
              <div
                ref={headRef}
                className="welcome-head relative"
                style={{ transformOrigin: "50% 78%" }}
              >
                <img
                  src={mascotUrl}
                  alt="KERNO — талисман платформы"
                  width={570}
                  height={1046}
                  draggable={false}
                  className="block h-[min(62vh,34rem)] w-auto max-w-full object-contain [filter:drop-shadow(0_18px_28px_rgba(36,33,57,0.18))] lg:h-[min(70vh,38rem)]"
                />
                <span
                  aria-hidden="true"
                  className={`welcome-lid${blink ? " is-closed" : ""}`}
                  style={lidStyle(EYE_LEFT)}
                />
                <span
                  aria-hidden="true"
                  className={`welcome-lid${blink ? " is-closed" : ""}`}
                  style={lidStyle(EYE_RIGHT)}
                />
              </div>
            </div>
          </div>
        </main>

        {/* ── Подпись внизу ────────────────────────────────────── */}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-line pt-4 text-[0.72rem] text-muted">
          <span>Личный темп · повторение по расписанию · без рекламы</span>
          <span className="tracking-[0.1em] uppercase opacity-70">kerno · 2026</span>
        </footer>
      </div>
    </div>
  );
}