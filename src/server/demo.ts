import sectional from "../lib/fixtures/sectional.json";
import { answerMillimetres, compare } from "../lib/clearance";
import type { FollowUp, Question } from "../lib/checklist";
import { initialAssessment, reevaluation } from "./prompts";

const axes = ["width", "depth"] as const;
const cabinetQuestions: Question[] = axes.map((axis) => ({
  id: "alcove." + axis,
  question: "What is the usable " + axis + " of the alcove?",
  answer_type: "measurement",
}));
const packageQuestion: Question = {
  id: "package.width",
  question:
    "How wide is the largest packaged section in its delivery orientation?",
  answer_type: "measurement",
};

export function demo(goal: string, inspection: boolean, update?: FollowUp) {
  const cabinet =
    goal.trim().toLowerCase() ===
    "will a 1.2 m wide, 45 cm deep cabinet fit in my alcove?";
  const sample = initialAssessment(sectional);
  if (!cabinet && !update && !inspection) return sample;
  const answers = new Map(update?.userAnswers.map((a) => [a.id, a.value]));
  const questions = cabinet
    ? cabinetQuestions
    : [...sample.missing_information];
  const rows = cabinet ? [] : [...sample.spatial_analysis];
  const changes: string[] = [];
  const risks: string[] = [];
  const tips: string[] = [];
  if (cabinet) {
    for (const axis of axes) {
      const id = "alcove." + axis;
      const value = answers.get(id);
      if (!value) continue;
      const check = compare(
        [answerMillimetres(value), "mm"],
        axis === "width" ? [1.2, "m"] : [45, "cm"],
      );
      rows.push({
        axis,
        ...check,
        source_ids: [id + " (" + value + ")", "Sample cabinet " + axis],
      });
      const gap = check.clearance_mm;
      changes.push(
        `Alcove ${axis} has ${gap === 0 ? "an exact fit with no margin" : Math.abs(gap) + " mm " + (gap < 0 ? "shortfall" : "to spare")}.`,
      );
      if (gap < 0)
        tips.push(
          axis === "width"
            ? "Choose a narrower cabinet."
            : "Choose a shallower cabinet.",
        );
    }
    risks.push("Installation space and delivery access remain unverified.");
    tips.push(
      "Check installation allowances and the delivery route before ordering.",
    );
  } else {
    const door = answers.get("entry.width");
    const side = answers.get("sofa.chaise");
    const pack = answers.get("package.width");
    if (door) {
      changes.push("The narrowest doorway measures " + door + ".");
      questions.push(packageQuestion);
    }
    if (door && pack) {
      const check = compare(
        [answerMillimetres(door), "mm"],
        [answerMillimetres(pack), "mm"],
      );
      rows.push({
        axis: "width",
        ...check,
        source_ids: [
          "entry.width (" + door + ")",
          "package.width (" + pack + ")",
        ],
      });
      changes.push(
        check.clearance_mm < 0
          ? "The package is too wide for straight delivery."
          : check.clearance_mm === 0
            ? "The package has no margin."
            : "The package clears the opening in this orientation.",
      );
    } else risks.push(sectional.risks_and_constraints[0]);
    if (side) changes.push("Chaise position recorded as " + side + ".");
    else risks.push(sectional.risks_and_constraints[1]);
    tips.push(...sectional.recommendations);
  }
  if (inspection) {
    risks.push(
      "The proposed work requires a licensed professional inspection.",
    );
    tips.push("Obtain licensed professional sign-off before proceeding.");
  }
  const missing = questions.filter((q) => !answers.has(q.id));
  const blocked = rows.some((row) => row.clearance_mm < 0);
  if (blocked) risks.push("A confirmed shortfall blocks the proposed fit.");
  const result = {
    verdict: {
      status: blocked
        ? "not_feasible"
        : missing.length || inspection
          ? "needs_information"
          : "feasible",
      summary:
        changes.join(" ") ||
        (cabinet
          ? "Confirm both alcove dimensions to check this cabinet."
          : sectional.verdict.summary),
      requires_pro_inspection: inspection,
    },
    spatial_analysis: rows,
    risks_and_constraints: risks,
    missing_information: missing,
    recommendations: tips,
  };
  return update
    ? reevaluation(result, update.previousAssessment, [...answers.keys()])
    : initialAssessment(result);
}
