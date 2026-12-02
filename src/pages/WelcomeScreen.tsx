import Monitor from "lucide-react/icons/monitor";
import UserRoundX from "lucide-react/icons/user-round-x";
import Zap from "lucide-react/icons/zap";
import appIcon from "@/assets/kerno-icon.png";
import owlReading from "@/assets/owl-1.png";
import "./welcome.css";

/** Силуэт лунного холма: пологий подъём к сове и спуск к правому краю. */
const GROUND_SILHOUETTE =
  "M0,300 L0,286 C36,268 74,232 120,206 C168,179 214,168 262,164 " +
  "C316,159 368,164 414,176 C466,190 520,214 566,244 L600,266 L600,300 Z";

/** Линия гребня без низа — для светового контура. */
const GROUND_CREST =
  "M0,286 C36,268 74,232 120,206 C168,179 214,168 262,164 " +
  "C316,159 368,164 414,176 C466,190 520,214 566,244 L600,266";

/** Кратеры: тёмная чаша и светлый нижний край. */
const GROUND_CRATERS = [
  { cx: 96, cy: 262, rx: 30, ry: 7 },
  { cx: 168, cy: 226, rx: 22, ry: 5 },
  { cx: 250, cy: 196, rx: 26, ry: 6 },
  { cx: 330, cy: 180, rx: 18, ry: 4 },
  { cx: 420, cy: 196, rx: 24, ry: 6 },
  { cx: 512, cy: 234, rx: 28, ry: 6 },
];

/**
 * Стартовый экран Kerno.
 * Тёмная космическая обложка: текст слева, сова с книгой на лунном
 * уступе справа. Иконка в шапке — та же, что у окна приложения.
 */
export function WelcomeScreen({ onStart }: { onStart: () => void }) {
  return (
    <div className="welcome">
      <span className="welcome-orbit welcome-orbit-a" aria-hidden="true" />
      <span className="welcome-orbit welcome-orbit-b" aria-hidden="true" />

      <header className="welcome-head">
        <a className="welcome-brand" href="#/" aria-label="Kerno — на главный экран">
          <img className="welcome-brand-icon" src={appIcon} alt="" aria-hidden="true" />
          <span className="welcome-brand-name">Kerno</span>
        </a>

        <ul className="welcome-stripes welcome-stripes-top" aria-hidden="true">
          <li />
          <li />
          <li />
        </ul>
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
          <span className="welcome-satellite" aria-hidden="true">
            <svg viewBox="0 0 96 64" fill="none">
              <rect x="1.5" y="17.5" width="27" height="29" rx="2"
                fill="rgb(126 96 190 / 0.45)" stroke="#cfbdf4" strokeWidth="1.4" />
              <path d="M10 17.5v29M20 17.5v29M1.5 32h27" stroke="rgb(207 189 244 / 0.45)" strokeWidth="1" />
              <rect x="67.5" y="17.5" width="27" height="29" rx="2"
                fill="rgb(126 96 190 / 0.45)" stroke="#cfbdf4" strokeWidth="1.4" />
              <path d="M76 17.5v29M86 17.5v29M67.5 32h27" stroke="rgb(207 189 244 / 0.45)" strokeWidth="1" />
              <path d="M28.5 32h11M56.5 32h11" stroke="#cfbdf4" strokeWidth="1.6" />
              <rect x="39.5" y="20.5" width="17" height="23" rx="2.5"
                fill="#2a1a4a" stroke="#e2d4ff" strokeWidth="1.6" />
              <path d="M48 20.5V12" stroke="#e2d4ff" strokeWidth="1.4" />
              <circle cx="48" cy="10" r="2.4" stroke="#e2d4ff" strokeWidth="1.4" />
            </svg>
          </span>

          <span className="welcome-spark welcome-spark-a" aria-hidden="true" />
          <span className="welcome-spark welcome-spark-b" aria-hidden="true" />
          <span className="welcome-spark welcome-spark-c" aria-hidden="true" />

          <svg
            className="welcome-ground"
            viewBox="0 0 600 300"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="kerno-ground-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#9b7ac9" />
                <stop offset="0.34" stopColor="#6f51a3" />
                <stop offset="0.72" stopColor="#422c66" />
                <stop offset="1" stopColor="#1d1430" />
              </linearGradient>
              <radialGradient id="kerno-ground-glow" cx="0.52" cy="0" r="0.72">
                <stop offset="0" stopColor="#c9a6f7" stopOpacity="0.4" />
                <stop offset="0.55" stopColor="#a97cff" stopOpacity="0.1" />
                <stop offset="1" stopColor="#a97cff" stopOpacity="0" />
              </radialGradient>
              <clipPath id="kerno-ground-clip">
                <path d={GROUND_SILHOUETTE} />
              </clipPath>
            </defs>

            <g clipPath="url(#kerno-ground-clip)">
              <rect width="600" height="300" fill="url(#kerno-ground-fill)" />
              <rect width="600" height="300" fill="url(#kerno-ground-glow)" />

              {GROUND_CRATERS.map(({ cx, cy, rx, ry }) => (
                <g key={`crater-${cx}`}>
                  <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="rgba(7,4,14,0.5)" />
                  <path
                    d={`M${cx - rx},${cy} a${rx},${ry} 0 0 0 ${rx * 2},0`}
                    fill="none"
                    stroke="rgba(198,170,255,0.16)"
                    strokeWidth="1.6"
                  />
                </g>
              ))}
            </g>

            <path
              d={GROUND_CREST}
              fill="none"
              stroke="rgba(206,178,255,0.34)"
              strokeWidth="2"
            />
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
        <ul className="welcome-stripes" aria-hidden="true">
          <li />
          <li />
          <li />
        </ul>
        <p>Бесплатно · без рекламы · прогресс хранится на устройстве</p>
      </footer>
    </div>
  );
}
