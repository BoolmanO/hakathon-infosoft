import { useId, type ReactElement } from "react";
import { diagramHeight, diagramWidth, parseLessonDiagram, type DiagramShape } from "@/lib/lesson-diagram";

function draw(shape: DiagramShape, index: number): ReactElement {
  const color = `diagram-tone-${shape.tone}`;
  if (shape.type === "text") {
    return <text key={index} className={color} x={shape.x} y={shape.y} textAnchor={shape.align ?? "start"} fill="currentColor">{shape.text}</text>;
  }
  const fill = "fill" in shape && shape.fill;
  const props = { className: `${color}${fill ? " diagram-tinted" : ""}`, stroke: "currentColor",
    fill: fill ? "currentColor" : "none", strokeWidth: 2, vectorEffect: "non-scaling-stroke" } as const;
  const strokeDasharray = "stroke" in shape && shape.stroke === "dashed" ? "5 5" : undefined;

  if (shape.type === "line" || shape.type === "arrow") {
    const [x1, y1] = shape.from;
    const [x2, y2] = shape.to;
    const line = <line {...props} x1={x1} y1={y1} x2={x2} y2={y2} strokeDasharray={strokeDasharray} />;
    if (shape.type === "line") return <g key={index}>{line}</g>;
    const length = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    return (
      <g key={index} className={color}>
        {line}
        <path {...props} strokeLinecap="round" strokeLinejoin="round"
          d={`M${x2 - 10 * ux + 5 * uy} ${y2 - 10 * uy - 5 * ux} L${x2} ${y2} L${x2 - 10 * ux - 5 * uy} ${y2 - 10 * uy + 5 * ux}`} />
      </g>
    );
  }
  if (shape.type === "rect") return <rect key={index} {...props} x={shape.x} y={shape.y} width={shape.width} height={shape.height} rx={6} />;
  if (shape.type === "circle") return <circle key={index} {...props} cx={shape.cx} cy={shape.cy} r={shape.radius} />;
  const points = shape.points.map((point) => point.join(",")).join(" ");
  return shape.type === "polygon" ? <polygon key={index} {...props} points={points} />
    : <polyline key={index} {...props} points={points} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={strokeDasharray} />;
}

export function LessonDiagram({ source }: { source: string }): ReactElement | null {
  const uid = useId();
  const diagram = parseLessonDiagram(source);
  if (!diagram) return null; // Optional art never blocks reading a valid lesson.

  return (
    <figure className="lesson-diagram">
      <div className="lesson-diagram-scroll" role="region" aria-label={`Иллюстрация: ${diagram.title}`} tabIndex={0}>
        <svg viewBox={`0 0 ${diagramWidth} ${diagramHeight}`} role="img"
          aria-labelledby={`${uid}-title`} aria-describedby={`${uid}-description`}>
          <title id={`${uid}-title`}>{diagram.title}</title>
          <desc id={`${uid}-description`}>{diagram.description}</desc>
          {diagram.elements.map(draw)}
        </svg>
      </div>
      <figcaption><strong>{diagram.title}</strong>{diagram.caption && <span>{diagram.caption}</span>}</figcaption>
    </figure>
  );
}
