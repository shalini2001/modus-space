import { parseAssessment, type Assessment } from "../../lib/schema";

// Both prompts must produce a complete v1 assessment, including on partial updates.
export const initialAssessment = parseAssessment;

export function reevaluation(
  output: unknown,
  previous: Assessment,
  resolvedIds: readonly string[],
  inspectionRequired = previous.verdict.requires_pro_inspection,
) {
  const next = parseAssessment(output);
  if (inspectionRequired && !next.verdict.requires_pro_inspection) {
    throw new Error(
      "An unresolved hazard still requires professional inspection.",
    );
  }
  for (const item of previous.missing_information) {
    const remaining = next.missing_information.find(({ id }) => id === item.id);
    if (
      !resolvedIds.includes(item.id) &&
      remaining?.answer_type !== item.answer_type
    ) {
      throw new Error("Missing or changed unresolved item " + item.id);
    }
  }
  return next;
}
