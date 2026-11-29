import { Button } from "@/components/ui/button";
import { currentLesson, currentModule } from "@/lib/demo-learning";

export function LessonPage() {
  return (
    <article className="panel" aria-labelledby="lesson-title">
      <p className="text-xs font-medium text-lesson">Урок {currentModule.completed + 1} из {currentModule.lessons.length}</p>
      <h2 id="lesson-title" className="mt-2 text-xl font-semibold tracking-tight">{currentLesson}</h2>
      <p className="mt-3 text-sm leading-relaxed">
        <code>asyncio.create_task()</code> планирует корутину как отдельную задачу. Пока она ждёт
        ввод-вывод, цикл событий может выполнять другую работу. Чтобы получить результат, используй
        <code> await task</code>.
      </p>
      <pre className="mt-4 overflow-x-auto rounded-md bg-lesson-soft p-3 text-xs text-lesson"><code>{`async def main():
    task = asyncio.create_task(load_data())
    await do_other_work()
    return await task`}</code></pre>
      <Button asChild variant="outline" className="mt-4">
        <a href="#/roadmap">Открыть роадмап</a>
      </Button>
    </article>
  );
}
