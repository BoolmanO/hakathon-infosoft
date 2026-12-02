import Monitor from "lucide-react/icons/monitor";
import UserRoundX from "lucide-react/icons/user-round-x";
import Zap from "lucide-react/icons/zap";
import appIcon from "@/assets/kerno-icon.png";
import owlReading from "@/assets/owl-1.png";
import "./welcome.css";

/**
 * Стартовый экран Kerno.
 * Тёмная «индиго-ночь»: текст слева, сова над лунным горизонтом справа,
 * дальняя планета и тусклые звёзды — фон, почти на грани видимости.
 * Иконка в шапке — та же, что у окна приложения.
 */
export function WelcomeScreen({ onStart }: { onStart: () => void }) {
  return (
    <div className="welcome">
      <span className="welcome-orbit" aria-hidden="true" />
      <span className="welcome-planet" aria-hidden="true" />
      <span className="welcome-vignette" aria-hidden="true" />

      <header className="welcome-head">
        <a className="welcome-brand" href="#/" aria-label="Kerno — на главный экран">
          <img className="welcome-brand-icon" src={appIcon} alt="" aria-hidden="true" />
          <span className="welcome-brand-name">Kerno</span>
        </a>
      </header>

      <main className="welcome-main">
        <div className="welcome-copy">
          <p className="welcome-eyebrow">Локальный учебный помощник</p>

          <h1 className="welcome-title">
            Учись спокойно.
            <span>Понимай глубже.</span>
          </h1>

          <p className="welcome-lede">
            Разбирай сложные темы, решай задачи шаг за шагом и выстраивай своё
            понимание — в удобном приложении на твоём устройстве.
          </p>

          <button type="button" className="welcome-cta" onClick={onStart}>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
              <path d="M8 5.5v13a1 1 0 0 0 1.53.85l9.5-6.5a1 1 0 0 0 0-1.7l-9.5-6.5A1 1 0 0 0 8 5.5z" />
            </svg>
            Начать обучение
            <svg className="welcome-cta-arrow" viewBox="0 0 24 24" aria-hidden="true" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 12h15M13 6l6 6-6 6" />
            </svg>
          </button>

          <ul className="welcome-traits">
            <li className="welcome-trait">
              <Monitor aria-hidden="true" />
              Локально
            </li>
            <li className="welcome-trait">
              <Zap aria-hidden="true" />
              Быстро
            </li>
            <li className="welcome-trait">
              <UserRoundX aria-hidden="true" />
              Без аккаунтов
            </li>
          </ul>
        </div>

        <div className="welcome-stage">
          <svg
            className="welcome-horizon"
            viewBox="0 0 600 300"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="kerno-horizon-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#464a78" />
                <stop offset="0.32" stopColor="#2d2f58" />
                <stop offset="0.7" stopColor="#1a1936" />
                <stop offset="1" stopColor="#0a0b1c" />
              </linearGradient>
              <radialGradient id="kerno-horizon-glow" cx="0.5" cy="0" r="0.65">
                <stop offset="0" stopColor="#8f8dd8" stopOpacity="0.32" />
                <stop offset="0.55" stopColor="#7d79e0" stopOpacity="0.08" />
                <stop offset="1" stopColor="#7d79e0" stopOpacity="0" />
              </radialGradient>
            </defs>

            <path className="welcome-horizon-body" d="M0,300 L0,150 C120,96 220,68 300,68 C380,68 480,96 600,150 L600,300 Z" />
            <rect className="welcome-horizon-glow" width="600" height="300" />
            <path className="welcome-horizon-crest-halo" d="M0,150 C120,96 220,68 300,68 C380,68 480,96 600,150" />
            <path className="welcome-horizon-crest" d="M0,150 C120,96 220,68 300,68 C380,68 480,96 600,150" />
          </svg>

          <img
            className="welcome-owl"
            src={owlReading}
            alt="Сова Kerno с книгой"
            width={483}
            height={545}
            draggable={false}
          />
        </div>
      </main>

      <footer className="welcome-foot">
        <p>Бесплатно · без рекламы · прогресс хранится на устройстве</p>
      </footer>
    </div>
  );
}
