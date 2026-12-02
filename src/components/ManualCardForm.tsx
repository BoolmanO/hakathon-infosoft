import { useId, useState, type FormEvent, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLearning } from "@/providers/learning";

export function ManualCardForm({ lessonId }: { lessonId?: string }): ReactElement {
  const learning = useLearning();
  const id = useId();
  const [frontMd, setFront] = useState("");
  const [backMd, setBack] = useState("");
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    try {
      await learning.addCard({ frontMd, backMd, lessonId });
      setFront("");
      setBack("");
      setStatus("Карточка сохранена.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Не удалось сохранить карточку.");
    } finally {
      setPending(false);
    }
  }

  return (
    <details className="rounded-8 border border-line bg-surface p-(--space-12)">
      <summary className="cursor-pointer text-sm font-medium">Добавить карточку</summary>
      <form onSubmit={submit} className="mt-(--space-12) grid gap-(--space-6)">
        <label className="text-sm" htmlFor={`${id}-front`}>Вопрос</label>
        <Input id={`${id}-front`} required value={frontMd} onChange={(event) => setFront(event.target.value)} />
        <label className="text-sm" htmlFor={`${id}-back`}>Ответ</label>
        <Input id={`${id}-back`} required value={backMd} onChange={(event) => setBack(event.target.value)} />
        <Button className="justify-self-start" type="submit" disabled={pending}>Сохранить карточку</Button>
        {status && <p role="status" className="text-sm text-muted">{status}</p>}
      </form>
    </details>
  );
}
