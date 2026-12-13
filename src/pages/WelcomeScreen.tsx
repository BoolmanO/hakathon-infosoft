import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import appIcon from "@/assets/kerno-icon.png";
import "./welcome.css";

export function WelcomeScreen({ onStart }: { onStart: () => void }) {
  return (
    <div className="welcome">
      <ThemeToggle className="welcome-theme" compact />

      <main className="welcome-main">
        <div className="welcome-copy">
          <h1><img className="welcome-icon" src={appIcon} width={72} height={72} alt="" /> Kerno</h1>
          <p>Учебные материалы, уроки и интервальное повторение в одном приложении.</p>
          <div className="flex flex-wrap gap-(--space-6)">
            <Button asChild><a href="#/demo">Попробовать демоурок</a></Button>
            <Button type="button" variant="outline" onClick={onStart}>Начать обучение</Button>
          </div>
        </div>

        <div className="welcome-preview" aria-hidden="true">
          <div className="welcome-sheet welcome-sheet-back" />
          <div className="welcome-sheet welcome-sheet-middle" />
          <div className="welcome-sheet welcome-sheet-front">
            <p className="welcome-sheet-header">Пример карточки</p>
            <p className="welcome-question">Что такое интервальное повторение?</p>
            <p className="welcome-answer">
              Возвращаться к материалу через всё более длинные интервалы.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
