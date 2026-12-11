import type { Assessment } from "./schema";

export type Question = Assessment["missing_information"][number];
export type Answer = Question & { value: string };
export type FollowUp = {
  turn: number;
  previousAssessment: Assessment;
  userAnswers: Answer[];
};
