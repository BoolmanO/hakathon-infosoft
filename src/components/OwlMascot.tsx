import owlExplains from "@/assets/owl-3.png";
import owlThinking from "@/assets/owl-2.png";
import owlReading from "@/assets/owl-1.png";
import owlIdle from "@/assets/owl-4.png";
import owlSleeping from "@/assets/owl-5.png";

/**
 * Позы талисмана-совы Kerno.
 *   explains — объясняет (с закрытыми глазами и волшебной палочкой)
 *   thinking — задумалась (лапка у подбородка)
 *   reading  — читает книгу
 *   idle     — обычная поза, приветливо машет крылом
 *   sleeping — спит, обняв книгу
 * Все — PNG с прозрачным фоном.
 */
export type OwlPose = "explains" | "thinking" | "reading" | "idle" | "sleeping";

const SOURCES: Record<OwlPose, { src: string; w: number; h: number }> = {
  explains: { src: owlExplains, w: 594, h: 548 },
  thinking: { src: owlThinking, w: 704, h: 1012 },
  reading: { src: owlReading, w: 483, h: 545 },
  idle: { src: owlIdle, w: 802, h: 1005 },
  sleeping: { src: owlSleeping, w: 775, h: 979 },
};

const ALT: Record<OwlPose, string> = {
  explains: "Сова Kerno объясняет тему",
  thinking: "Сова Kerno задумалась над задачей",
  reading: "Сова Kerno читает книгу",
  idle: "Сова Kerno",
  sleeping: "Сова Kerno спит, обняв книгу",
};

export function OwlMascot({ pose, className }: { pose: OwlPose; className?: string }) {
  const { src, w, h } = SOURCES[pose];
  return (
    <img
      className={className}
      src={src}
      alt={ALT[pose]}
      width={w}
      height={h}
      draggable={false}
    />
  );
}
