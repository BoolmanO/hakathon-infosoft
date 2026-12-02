import { isCorrectAnswer, questionView } from "./mock/assessment";
import { pythonDiagnosticTopics } from "./mock/programming/diagnostic";
import type { Answers, DiagnosticLevel, DiagnosticProfile, Question, QuestionView } from "./types";

const MIN_QUESTIONS = 10;
const MAX_QUESTIONS = 15;

export type DiagnosticTopic = {
  lessonId: string;
  title: string;
  questions: readonly { difficulty: DiagnosticLevel; question: Question }[];
};

export type DiagnosticResponse = { questionId: string; answer: string | null };

export type DiagnosticStep = {
  question: QuestionView;
  difficulty: DiagnosticLevel;
  number: number;
  maxQuestions: number;
};

type Item = DiagnosticTopic["questions"][number] & { lessonId: string };
type Evidence = Item & { correct: boolean; answer: string | null };

function topicProgress(topic: DiagnosticTopic, evidence: readonly Evidence[]) {
  const responses = evidence.filter(({ lessonId }) => lessonId === topic.lessonId);
  const successes = responses.filter(({ correct }) => correct);
  const highest = successes.reduce<number>((level, { difficulty }) => Math.max(level, difficulty), 0);
  const misses = responses.filter(({ correct }) => !correct);
  const known = successes.length >= 2 && highest >= 3 && misses.every(({ difficulty }) => difficulty > highest);
  const weak = misses.length >= 2 && highest < 3;
  return { topic, count: responses.length, known, weak, highest };
}

function nextItem(evidence: readonly Evidence[]): Item | undefined {
  if (evidence.length >= MAX_QUESTIONS) return undefined;
  const last = evidence.at(-1);
  const target = last ? Math.max(1, Math.min(5, last.difficulty + (last.correct ? 1 : -1))) : 3;
  const asked = new Set(evidence.map(({ question }) => question.id));
  const available = pythonDiagnosticTopics.map((topic) => topicProgress(topic, evidence))
    .filter(({ known, weak }) => evidence.length < MIN_QUESTIONS || (!known && !weak))
    .sort((left, right) => left.count - right.count);

  for (const { topic } of available) {
    const item = topic.questions.filter(({ question }) => !asked.has(question.id))
      .sort((left, right) => Math.abs(left.difficulty - target) - Math.abs(right.difficulty - target))[0];
    if (item) return { ...item, lessonId: topic.lessonId };
  }
}

function replay(responses: readonly DiagnosticResponse[]): Evidence[] {
  const evidence: Evidence[] = [];
  for (const { questionId, answer } of responses) {
    const item = nextItem(evidence);
    if (!item || item.question.id !== questionId) throw new Error("Ответ не соответствует текущему вопросу диагностики.");
    const { question } = item;
    if (answer !== null && (!answer.trim() || (question.kind === "choice" && !question.options.some(({ id }) => id === answer)))) {
      throw new Error("Выбери вариант ответа или нажми «Не знаю».");
    }
    evidence.push({ ...item, answer, correct: answer !== null && isCorrectAnswer(question, answer) });
  }
  return evidence;
}

export function nextDiagnosticStep(responses: readonly DiagnosticResponse[]): DiagnosticStep | null {
  const item = nextItem(replay(responses));
  return item ? {
    question: questionView(item.question), difficulty: item.difficulty, number: responses.length + 1,
    maxQuestions: MAX_QUESTIONS,
  } : null;
}

export function finishDiagnostic(responses: readonly DiagnosticResponse[]): {
  questions: Question[];
  answers: Answers;
  profile: DiagnosticProfile;
  knownLessonIds: string[];
} {
  const evidence = replay(responses);
  if (evidence.length < MIN_QUESTIONS || nextItem(evidence)) throw new Error("Ответь на оставшиеся вопросы диагностики.");
  const progress = pythonDiagnosticTopics.map((topic) => topicProgress(topic, evidence));
  const known = progress.filter(({ known }) => known);
  const levels = progress.map(({ highest }) => highest).sort((left, right) => left - right);
  const median = levels[Math.floor(levels.length / 2)] ?? 0;
  const estimated: DiagnosticLevel = median >= 5 ? 5 : median >= 4 ? 4 : median >= 3 ? 3 : median >= 2 ? 2 : 1;

  return {
    questions: evidence.map(({ question, lessonId }) => ({ ...question, lessonId })),
    answers: Object.fromEntries(evidence.map(({ question, answer }) => [question.id, answer ?? ""])),
    profile: {
      known_topics: known.map(({ topic }) => topic.title),
      weak_topics: progress.filter(({ known }) => !known).map(({ topic }) => topic.title),
      estimated_level: estimated,
    },
    knownLessonIds: known.map(({ topic }) => topic.lessonId),
  };
}
