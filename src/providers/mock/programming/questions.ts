import type { Question } from "../../types";

export function choice(id: string, promptMd: string, labels: string[], correct: number, explanationMd: string): Question {
  const options = labels.map((labelMd, index) => ({ id: String(index + 1), labelMd }));
  return { id, kind: "choice", promptMd, options, correctOptionId: String(correct), explanationMd };
}

export function short(id: string, promptMd: string, answer: string, explanationMd: string): Question {
  return { id, kind: "short", promptMd, acceptedAnswers: [answer], solutionMd: "`" + answer + "`", explanationMd };
}
