import Ajv2020 from "ajv/dist/2020";
import schema from "./assessment.v1.schema.json";
import type { Assessment } from "./assessment";

export type { Assessment };
const ajv = new Ajv2020({ strict: true, allErrors: true });
const validate = ajv.compile<Assessment>(schema);

export function parseAssessment(value: unknown): Assessment {
  if (!validate(value)) {
    throw new Error(ajv.errorsText(validate.errors, { dataVar: "assessment" }));
  }
  const ids = new Set<string>();
  for (const item of value.missing_information) {
    if (!item.id.trim() || !item.question.trim() || ids.has(item.id)) {
      throw new Error(
        "missing_information requires unique IDs and nonempty questions.",
      );
    }
    ids.add(item.id);
  }
  return value;
}
