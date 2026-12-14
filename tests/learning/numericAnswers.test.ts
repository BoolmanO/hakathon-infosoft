import assert from "node:assert/strict";
import test from "node:test";
import { chooseShortAnswerMode, matchesShortAnswer, parseExactNumber } from "../../src/providers/short-answer";
import { assessmentView, isCorrectAnswer, type Assessment } from "../../src/providers/mock/assessment";
import { createMockLearningProvider, type CourseCatalog } from "../../src/providers/mock/learning";
import { generateModuleExam } from "../../src/lib/lesson-methodist";
import type { CourseLesson, Question } from "../../src/providers/types";

const numeric = "numeric-equivalent";

test("дроби и десятичные записи сравниваются точно, без округления и потери цифр", () => {
  for (const answer of ["½", "0,5", "0.50", "2 / 4", ".5", "５／１０", "  +0,50 "]) {
    assert.equal(matchesShortAnswer(numeric, answer, ["1/2"]), true, answer);
  }
  for (const answer of ["−1½", "-1 1/2", "-3/2", "3/-2", "-1,50"]) {
    assert.equal(matchesShortAnswer(numeric, answer, ["-1.5"]), true, answer);
  }
  assert.equal(matchesShortAnswer(numeric, "0.333", ["1/3"]), false);
  assert.equal(matchesShortAnswer(numeric, "9007199254740993", ["9007199254740992"]), false);
  assert.equal(matchesShortAnswer(numeric, "1½", ["11/2"]), false);
  assert.equal(matchesShortAnswer(numeric, "-0", ["0/2"]), true);
});

test("выражения, степени, проценты и недопустимые дроби не выдаются за числа", () => {
  for (const value of ["", "/", "1/0", "7 5/3", "1/2/3", "9−1", "2²", "0,5 м", "50%", "1e2", "0.5x", "9".repeat(129)]) {
    assert.equal(parseExactNumber(value), null, value);
  }
});

test("конкретный формат и округление сохраняют заданные написания", () => {
  for (const prompt of ["Округли ответ до сотых.", "Ответ запиши с двумя знаками после запятой.",
    "Запиши десятичным числом.", "Введи несократимую дробь.", "Write the answer as a decimal."]) {
    assert.equal(chooseShortAnswerMode(numeric, prompt, ["0.50"]), "exact", prompt);
  }
  assert.equal(chooseShortAnswerMode(numeric, "Найди половину единицы.", ["0.50"]), numeric);
  assert.equal(chooseShortAnswerMode(numeric, "Назови термин.", ["медиана"]), "exact");
  assert.equal(chooseShortAnswerMode(undefined, "Сколько?", ["0.5"]), "exact");
  assert.equal(matchesShortAnswer("exact", "0.5", ["0.50"]), false);
  assert.equal(matchesShortAnswer("exact", "½", ["1/2"]), false);
  assert.equal(matchesShortAnswer(undefined, "0,50", ["0.50"]), false);
  assert.equal(matchesShortAnswer("exact", "0,50", ["0,50"]), true);
  assert.equal(matchesShortAnswer("exact", "2²", ["22"]), false);
});

const short: Extract<Question, { kind: "short" }> = {
  id: "q1", kind: "short", promptMd: "Найди половину единицы.", explanationMd: "Делим единицу на два.",
  acceptedAnswers: ["0.50"], answerMode: numeric, solutionMd: "0,5",
};
const lesson: CourseLesson = {
  id: "lesson", title: "Дроби", summary: "", objectives: [], contentMd: "Половина единицы.",
  quiz: [short], theses: [],
};
const catalog: CourseCatalog = {
  course: { id: "course-1", title: "Математика", description: "" },
  modules: [{
    id: "module", title: "Дроби", description: "", lessons: [lesson],
    exam: { id: "exam", passingPercent: 70, questions: [{ ...short, lessonId: lesson.id }] },
  }],
};

test("эквивалентный ответ засчитывается в тесте и контрольной без ложной карточки", () => {
  const engine = createMockLearningProvider({ catalog });
  assert.equal(engine.getLesson(lesson.id).quiz.questions[0].kind, "short");
  const quiz = engine.submitQuiz(lesson.id, { q1: "½" }, "quiz-attempt");
  const exam = engine.submitExam("module", { q1: "2/4" }, "exam-attempt");
  assert.equal(quiz.percent, 100);
  assert.equal(exam.percent, 100);
  assert.deepEqual(engine.listCards(), []);
  const wrong = engine.submitQuiz(lesson.id, { q1: "1/3" }, "wrong-attempt");
  assert.equal(wrong.percent, 0);
  assert.equal(engine.listCards()[0].sourceType, "QUIZ_MISTAKE");
});

test("пользователь подсказку видит, а образцы допустимых ответов не раскрываются до проверки", () => {
  const assessment: Assessment = { id: "exam", kind: "exam", title: "Дроби", passingPercent: 70, questions: [short] };
  assert.deepEqual(assessmentView(assessment).questions, [{ id: "q1", kind: "short", promptMd: short.promptMd, answerMode: numeric }]);
});

test("генератор передаёт отметку о свободной записи, но не ослабляет требование округления", async () => {
  const originals = ["window", "isTauri"].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { __TAURI_INTERNALS__: {
      async invoke(method: string, args: { messages: {role: string; content: string}[] }) {
        assert.equal(method, "llm_chat");
        assert.match(args.messages[0].content, /numeric-equivalent/);
        const exact = { ...short, lessonId: "lesson", promptMd: "Округли ответ до сотых.", acceptedAnswers: ["0,50"] };
        const choice = (i: number) => ({
          kind: "choice", lessonId: "lesson", promptMd: "Выбор " + i, options: ["a", "b", "c"], correctIndex: 0, explanationMd: "Ответ a."
        });
        return { content: JSON.stringify({ questions: [{ ...short, lessonId: "lesson" }, exact, choice(1), choice(2), choice(3)] }) };
      },
    } },
  });
  try {
    const questions = await generateModuleExam({
      courseTitle: "Курс", moduleTitle: "Дроби", previousPrompts: [],
      lessons: [{ id: "lesson", title: "Дроби", summary: "", objectives: [], contentMd: "Две записи одного числа." }],
    }, 0);
    const [flexible, exact] = questions;
    assert.equal(flexible.kind === "short" && flexible.answerMode, numeric);
    assert.ok(isCorrectAnswer(flexible, "½"));
    assert.deepEqual(exact.kind === "short" && exact.acceptedAnswers, ["0,50"]);
    assert.equal(exact.kind === "short" && exact.answerMode, "exact");
    assert.equal(isCorrectAnswer(exact, "0.50"), false);
  } finally {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
