import ArrowRight from "lucide-react/icons/arrow-right";
import Atom from "lucide-react/icons/atom";
import ChevronLeft from "lucide-react/icons/chevron-left";
import ChevronRight from "lucide-react/icons/chevron-right";
import FlipHorizontal2 from "lucide-react/icons/flip-horizontal-2";
import Orbit from "lucide-react/icons/orbit";
import Play from "lucide-react/icons/play";
import Shapes from "lucide-react/icons/shapes";
import { useState } from "react";
import { GlassCard } from "@/components/liquid-glass/glass-card";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import appIcon from "@/assets/book.svg?no-inline";
import saturn from "@/assets/saturn.webp";
import molecule from "@/assets/molecule.webp";
import torus from "@/assets/torus.webp";
import "./welcome.css";

const examples = [
  {
    subject: "Астрономия", Icon: Orbit, image: saturn,
    question: "Из чего состоят кольца Сатурна?",
    answer: "В основном из частиц водяного льда. Среди них встречаются пыль и обломки горных пород.",
  },
  {
    subject: "Химия", Icon: Atom, image: molecule,
    question: "Сколько атомов в молекуле воды?",
    answer: "Три атома. Два атома водорода соединены с одним атомом кислорода. Отсюда и формула H₂O.",
  },
  {
    subject: "Геометрия", Icon: Shapes, image: torus,
    question: "Как называется эта фигура?",
    answer: "Тор. Такую поверхность можно получить, вращая окружность вокруг оси в её плоскости за пределами круга.",
  },
];

const cardOptics = {
  borderColor: "#ffffff", borderAlpha: 0.85, borderWidth: 1.4, light: 0.35,
  refraction: 0.56, saturation: 1.1,
  dark: { tintColor: "#201d47", tint: 0.64, borderAlpha: 0.43 },
};

function PreviewDeck() {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const { subject, Icon, image, question, answer } = examples[index];

  function move(step: number) {
    setIndex((previous) => (previous + step + examples.length) % examples.length);
    setRevealed(false);
  }

  return (
    <section className="welcome-preview" aria-label="Примеры карточек">
      <div className="deck-stack">
        <div className="deck-back" aria-hidden="true" />
        <div className="deck-middle" aria-hidden="true" />
        <div className="card-flip" key={subject} data-revealed={revealed}>
          <GlassCard className="deck-face" tint={0.58} blur={16} optics={cardOptics} aria-hidden={revealed}>
            <div className="deck-meta">
              <span><Icon aria-hidden="true" />{subject}</span>
              <span>{index + 1} / {examples.length}</span>
            </div>
            <div className="deck-art"><img src={image} alt="" /></div>
            <h2>{question}</h2>
            <span className="deck-hint"><FlipHorizontal2 aria-hidden="true" />Перевернуть</span>
          </GlassCard>
          <div className="deck-face deck-answer" aria-hidden={!revealed}>
            <div className="deck-meta">
              <span><Icon aria-hidden="true" />Ответ</span>
              <span>{index + 1} / {examples.length}</span>
            </div>
            <p>{answer}</p>
            <span className="deck-hint"><FlipHorizontal2 aria-hidden="true" />К вопросу</span>
          </div>
        </div>
        <button
          type="button"
          className="deck-trigger"
          aria-label={revealed ? "Показать вопрос" : "Перевернуть карточку"}
          aria-expanded={revealed}
          onClick={() => setRevealed(!revealed)}
        />
      </div>
      <div className="deck-nav">
        <Button variant="clear" aria-label="Предыдущая карточка" onClick={() => move(-1)}><ChevronLeft aria-hidden="true" /></Button>
        <span className="deck-dots" aria-hidden="true">
          {examples.map((example, i) => <span key={example.subject} data-active={i === index} />)}
        </span>
        <Button variant="clear" aria-label="Следующая карточка" onClick={() => move(1)}><ChevronRight aria-hidden="true" /></Button>
      </div>
      <p className="sr-only" aria-live="polite">{revealed ? answer : question}</p>
    </section>
  );
}

export function WelcomeScreen({ onStart }: { onStart: () => void }) {
  return (
    <div className="welcome">
      <ThemeToggle className="welcome-theme" />
      <main className="welcome-main">
        <div className="welcome-copy">
          <h1><img src={appIcon} width={80} height={80} alt="" />Kerno</h1>
          <p>Персональные уроки и интервальное повторение по твоим материалам.</p>
          <div className="welcome-actions">
            <Button size="lg" type="button" onClick={onStart}>Начать обучение <ArrowRight aria-hidden="true" /></Button>
            <Button size="lg" asChild variant="clear">
              <a href="#/demo"><Play aria-hidden="true" fill="currentColor" />Демоурок</a>
            </Button>
          </div>
        </div>
        <PreviewDeck />
      </main>
    </div>
  );
}
