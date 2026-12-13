import { z } from "zod";

export const diagramWidth = 640;
export const diagramHeight = 360;
const x = z.number().min(0).max(diagramWidth);
const y = z.number().min(0).max(diagramHeight);
const tone = z.enum(["ink", "primary", "secondary", "tertiary", "accent"]);
const stroke = z.enum(["solid", "dashed"]);
const point = z.tuple([x, y]);
const label = (max: number) => z.string().trim().min(1).max(max);
const line = { from: point, to: point, tone, stroke: stroke.optional() };

const shape = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("line"), ...line }),
  z.strictObject({ type: z.literal("arrow"), ...line }).refine(({ from, to }) => Math.hypot(to[0] - from[0], to[1] - from[1]) >= 12),
  z.strictObject({ type: z.literal("polyline"), points: z.array(point).min(2).max(64), tone, stroke: stroke.optional() }),
  z.strictObject({ type: z.literal("polygon"), points: z.array(point).min(3).max(32), tone, fill: z.boolean().optional() }),
  z.strictObject({ type: z.literal("rect"), x, y, width: z.number().min(4).max(640), height: z.number().min(4).max(360), tone, fill: z.boolean().optional() })
    .refine((item) => item.x + item.width <= diagramWidth && item.y + item.height <= diagramHeight),
  z.strictObject({ type: z.literal("circle"), cx: x, cy: y, radius: z.number().min(3).max(160), tone, fill: z.boolean().optional() })
    .refine(({ cx, cy, radius }) => cx >= radius && cy >= radius && cx + radius <= diagramWidth && cy + radius <= diagramHeight),
  z.strictObject({ type: z.literal("text"), x, y, text: label(72), tone, align: z.enum(["start", "middle", "end"]).optional() }),
]);

const diagramSchema = z.strictObject({
  version: z.literal(1),
  title: label(96),
  description: label(360),
  caption: label(240).optional(),
  elements: z.array(shape).min(1).max(40),
});

export type DiagramShape = z.infer<typeof shape>;

export function parseLessonDiagram(source: string) {
  // Bound the parse before allocating a large JSON structure.
  if (source.length > 16_000) return null;
  try {
    const result = diagramSchema.safeParse(JSON.parse(source));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
