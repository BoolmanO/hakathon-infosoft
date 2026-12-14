import type { CourseCatalog, LearningSnapshot } from "./mock/learning";
import { newSchedule } from "./mock/scheduler";
import type { CourseLesson, Question } from "./types";

export const demoCourseId = "kerno-demo-derivatives-v1";
export const demoLessonId = `${demoCourseId}:lesson`;
const moduleId = `${demoCourseId}:module`;

function choice(id: string, promptMd: string, answers: [string, string, string], correctIndex: number, explanationMd: string): Question {
  const options = answers.map((labelMd, index) => ({ id: `o${index + 1}`, labelMd }));
  return { id, kind: "choice", promptMd, options, correctOptionId: options[correctIndex].id, explanationMd };
}

const diagram = {"version":1,"title":"Парабола и касательная","description":"Парабола y = x² и прямая y = 2x − 1 соприкасаются в точке (1; 1); у обеих одинаковый наклон в этой точке.","caption":"В точке (1; 1) касательная показывает скорость изменения функции: её наклон равен 2.","elements":[{"type":"arrow","from":[104,280],"to":[550,280],"tone":"ink"},{"type":"arrow","from":[300,320],"to":[300,40],"tone":"ink"},{"type":"polyline","points":[[150.0,64.0],[168.8,114.6],[187.5,158.5],[206.2,195.6],[225.0,226.0],[243.8,249.6],[262.5,266.5],[281.2,276.6],[300.0,280.0],[318.8,276.6],[337.5,266.5],[356.2,249.6],[375.0,226.0],[393.8,195.6],[412.5,158.5],[431.2,114.6],[450.0,64.0]],"tone":"primary"},{"type":"line","from":[300,334],"to":[500,46],"tone":"accent"},{"type":"line","from":[375,226],"to":[375,280],"tone":"secondary","stroke":"dashed"},{"type":"line","from":[300,226],"to":[375,226],"tone":"secondary","stroke":"dashed"},{"type":"circle","cx":375,"cy":226,"radius":5,"tone":"accent","fill":true},{"type":"text","x":565,"y":283,"text":"x","tone":"ink"},{"type":"text","x":286,"y":44,"text":"y","tone":"ink"},{"type":"text","x":125,"y":80,"text":"y = x²","tone":"primary"},{"type":"text","x":500,"y":70,"text":"y = 2x − 1","tone":"accent"},{"type":"text","x":372,"y":299,"text":"1","tone":"secondary"},{"type":"text","x":388,"y":225,"text":"(1; 1)","tone":"secondary"}]};

const lesson: CourseLesson = {
  id: demoLessonId,
  title: "Правило степени",
  summary: "Научись находить производную степенной функции и понимать её наклон.",
  format: "markdown",
  objectives: ["Вычислять производную степени и не терять коэффициент.", "Связывать значение производной с наклоном касательной."],
  contentMd: [
    "## Зачем нужна производная",
    "У прямой наклон одинаков везде. У параболы он меняется от точки к точке. Производная описывает этот наклон: это коэффициент при x в уравнении касательной.",
    `\`\`\`kerno-diagram\n${JSON.stringify(diagram)}\n\`\`\``,
    "## Как работает правило",
    "Если показатель $n$ — натуральное число, то производная $x^n$ равна $nx^{n-1}$. Старый показатель становится множителем, а новая степень уменьшается на единицу.",
    "У $f(x)=3x^4$ множитель 3 никуда не исчезает. Умножаем его на 4 и уменьшаем степень: $f'(x)=12x^3$.",
    "## Проверь себя",
    "Для $x^2$ получаем $f'(x)=2x$. При $x=1$ наклон равен 2. Теперь попробуй мини-тест. Неверный ответ станет карточкой, которую можно повторить сразу.",
  ].join("\n\n"),
  quiz: [
    choice("power", "Чему равна производная $x^4$?", ["$x^3$", "$4x^3$", "$4x^4$"], 1,
      "Умножаем на исходный показатель 4 и уменьшаем степень: $4x^{4-1}=4x^3$."),
    choice("factor", "Найди производную $3x^2$.", ["$6x$", "$3x$", "$2x$"], 0,
      "Постоянный коэффициент 3 остаётся множителем: $3 \\cdot 2x = 6x$."),
    choice("slope", "Каков наклон касательной к $y=x^2$ при $x=1$?", ["0", "1", "2"], 2,
      "Производная равна $2x$. Подставляем $x=1$ и получаем 2."),
  ],
  theses: [],
};

export const demoCatalog: CourseCatalog = {
  course: { id: demoCourseId, title: "Первые производные", description: "Демо: правило степени, мини-тест и повторение." },
  modules: [{ id: moduleId, title: "Основы производной", description: "От графика к правилу степени.", lessons: [lesson] }],
};

export function createDemoSnapshot(now = new Date()): LearningSnapshot {
  return {
    completed: [], skipped: [], attempts: [], reviews: [],
    cards: [{
      id: `${demoCourseId}:sample`, courseId: demoCourseId, lessonId: demoLessonId, moduleId,
      sourceType: "LESSON_THESIS",
      frontMd: "Как понять знак производной по касательной?",
      backMd: "Если касательная поднимается слева направо, её наклон положительный. Если опускается — отрицательный. На горизонтальной касательной наклон равен нулю.",
      createdAt: now.toISOString(), schedule: newSchedule(now),
    }],
  };
}
