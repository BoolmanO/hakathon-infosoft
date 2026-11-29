import { useId, useState } from "react";
import { Button } from "@/components/ui/button";

const choices = [
  "Блокирует цикл событий до завершения корутины",
  "Планирует её выполнение как отдельной задачи",
  "Запускает корутину в новом процессе",
];

export function DiagnosticsPage() {
  const heading = useId();
  const [choice, setChoice] = useState<number>();
  const [checked, setChecked] = useState(false);

  return (
    <section className="panel" aria-labelledby={heading}>
      <h2 id={heading} className="text-lg font-semibold">Асинхронные задачи</h2>
      <fieldset className="mt-3">
        <legend className="text-sm font-medium">Что делает asyncio.create_task()?</legend>
        <div className="mt-2 space-y-2">
          {choices.map((option, index) => (
            <label key={option} className="flex cursor-pointer items-start gap-2 rounded-md border border-line px-3 py-2 text-sm has-checked:border-primary-line has-checked:bg-primary-soft">
              <input
                className="peer mt-1 focus-visible:outline-none"
                type="radio"
                name="diagnostic-answer"
                checked={choice === index}
                onChange={() => { setChoice(index); setChecked(false); }}
              />
              <span className="peer-focus-visible:underline peer-focus-visible:underline-offset-4">{option}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Button className="mt-4" type="button" disabled={choice === undefined} onClick={() => setChecked(true)}>
        Проверить ответ
      </Button>
      <p className={`text-sm [&:not(:empty)]:mt-3 ${choice === 1 ? "text-library" : "text-lesson"}`} role="status">
        {checked && (choice === 1 ? "Верно. Задачу выполняет цикл событий." : "Попробуй ещё раз. Корутина выполняется в том же цикле событий.")}
      </p>
    </section>
  );
}
