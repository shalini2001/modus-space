import { parseAssessment } from "../lib/schema";
import { answerMillimetres } from "../lib/clearance";
import type { Answer, FollowUp } from "../lib/checklist";
export class InputError extends Error {}

export function followUp(input: Record<string, unknown>): FollowUp {
  const { turn, previousAssessment, userAnswers } = input;
  if (
    typeof turn !== "number" ||
    !Number.isSafeInteger(turn) ||
    turn < 2 ||
    !Array.isArray(userAnswers) ||
    Object.keys(input).length !== 4
  )
    throw new InputError("Check the turn and checklist format.");
  const previous = parseAssessment(previousAssessment);
  const seen = new Set<string>();
  const answers: Answer[] = [];
  for (const answer of userAnswers) {
    const { id, value } = answer ?? {};
    if (
      typeof id !== "string" ||
      !id.trim() ||
      seen.has(id) ||
      typeof value !== "string" ||
      value.length > 2000 ||
      Object.keys(answer).some(
        (k) => !["id", "value", "question", "answer_type"].includes(k),
      )
    )
      throw new InputError("Use one answer per checklist item.");
    seen.add(id);
    const current = previous.missing_information.find((q) => q.id === id);
    // Resolved questions travel with their answers in this stateless session.
    const { question, answer_type } = current ?? answer;
    if (
      (!current && turn === 2) ||
      typeof question !== "string" ||
      !question.trim() ||
      !["measurement", "text"].includes(answer_type) ||
      (answer.answer_type !== undefined &&
        answer.answer_type !== answer_type) ||
      (answer.question !== undefined && answer.question !== question)
    )
      throw new InputError("Check the question and answer type.");
    if (!value.trim()) continue;
    if (answer_type === "measurement") {
      try {
        answerMillimetres(value);
      } catch {
        throw new InputError(
          "Enter one positive measurement in m, cm or mm, precise to whole millimetres.",
        );
      }
    }
    answers.push({ id, question, answer_type, value: value.trim() });
  }
  if (!answers.length)
    throw new InputError("Answer at least one checklist item.");
  return { turn, previousAssessment: previous, userAnswers: answers };
}
