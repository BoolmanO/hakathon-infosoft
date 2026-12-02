import type { Answers, AssessmentResult, AssessmentView, Question, QuestionView } from "../types";

export type Assessment = Omit<AssessmentView, "questions"> & { questions: Question[] };

export function questionView(question: Question): QuestionView {
  const { id, kind, promptMd } = question;
  return kind === "choice"
    ? { id, kind, promptMd, options: question.options }
    : { id, kind, promptMd };
}

export function assessmentView(assessment: Assessment): AssessmentView {
  return { ...assessment, questions: assessment.questions.map(questionView) };
}

function normalizeAnswer(answer: string) {
  return answer.normalize("NFKC").trim().replace(/\s+/g, " ");
}

export function isCorrectAnswer(question: Question, answer: string): boolean {
  const response = answer.trim();
  return response !== "" && (question.kind === "choice"
    ? response === question.correctOptionId
    : question.acceptedAnswers.some((candidate) => normalizeAnswer(candidate) === normalizeAnswer(response)));
}

export function grade(assessment: Assessment, answers: Answers, attemptId: string, now: Date): AssessmentResult {
  const graded = assessment.questions.map((question) => {
    const response = Object.hasOwn(answers, question.id) ? answers[question.id].trim() : "";
    const chosenOption = question.kind === "choice"
      ? question.options.find((option) => option.id === response)
      : undefined;
    const correctAnswerMd = question.kind === "choice"
      ? question.options.find((option) => option.id === question.correctOptionId)!.labelMd
      : question.solutionMd;
    const correct = isCorrectAnswer(question, response);
    return {
      questionId: question.id,
      lessonId: question.lessonId,
      promptMd: question.promptMd,
      answered: response !== "",
      correct,
      submittedAnswer: chosenOption?.labelMd ?? response,
      ...(chosenOption ? { submittedAnswerMd: chosenOption.labelMd } : {}),
      correctAnswerMd,
      explanationMd: question.explanationMd,
    };
  });
  const percent = Math.round(100 * graded.filter(({ correct }) => correct).length / graded.length);
  return {
    attemptId,
    assessmentId: assessment.id,
    kind: assessment.kind,
    submittedAt: now.toISOString(),
    percent,
    passed: percent >= assessment.passingPercent,
    answers: graded,
    addedCardIds: [],
  };
}
