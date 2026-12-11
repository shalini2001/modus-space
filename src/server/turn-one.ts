import OpenAI from "openai";
import { compare, millimetres } from "../lib/clearance";
import sectional from "../lib/fixtures/sectional.json";
import schema from "../lib/schema/assessment.v1.schema.json";
import { initialAssessment } from "./prompts";
import { feasibility } from "./prompts/turn-one";
import type { Draft, Evidence } from "./submission";

export function liveEnabled() {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

// Keep source references readable and unique even when a field repeats a value.
function measurements(draft: Draft) {
  const facts = new Map<string, number>();
  const metric = /(?<![\w.,+\-/])(\d+(?:\.\d+)?)\s*(mm|cm|m)\b/gi;
  for (const [field, text] of Object.entries(draft)) {
    for (const match of text.matchAll(metric)) {
      const unit = match[2].toLowerCase() as "mm" | "cm" | "m";
      try {
        const mm = millimetres([Number(match[1]), unit]);
        facts.set(`${field} #${facts.size + 1} (${match[0]})`, mm);
      } catch {
        // Unsupported precision or nonpositive values require clarification.
      }
    }
  }
  return facts;
}

export async function assess(draft: Draft, images: Evidence[] = []) {
  if (!liveEnabled()) return initialAssessment(sectional);

  const facts = measurements(draft);
  const inspectionRequired =
    /\b(load[- ]?bearing|structural|electrical|wiring|plumbing|gas line)\b|\b(remov\w*|demolish\w*|knock\w* down)\b[^.!?]*\bwall\b/i.test(
      Object.values(draft).join(" "),
    );
  const client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY?.trim(),
    logLevel: "off",
    timeout: 45_000,
    maxRetries: 0,
  });
  const context = JSON.stringify({
    draft,
    measurements_mm: Object.fromEntries(facts),
    inspectionRequired,
  });
  const response = await client.responses.create({
    model: process.env.OPENAI_MODEL?.trim() || "gpt-5-mini",
    store: false,
    instructions: feasibility,
    input: images.length
      ? [
          {
            role: "user",
            content: [
              { type: "input_text", text: context },
              ...images.flatMap(({ label, dataUrl }) => [
                { type: "input_text" as const, text: label },
                {
                  type: "input_image" as const,
                  image_url: dataUrl,
                  detail: "high" as const,
                },
              ]),
            ],
          },
        ]
      : context,
    text: {
      format: {
        type: "json_schema",
        name: "assessment_v1",
        strict: true,
        schema,
      },
    },
  });
  if (
    response.status !== "completed" ||
    response.output.some(
      (item) =>
        item.type === "message" &&
        item.content.some((part) => part.type === "refusal"),
    )
  )
    throw new Error("Incomplete or refused assessment");

  const result = initialAssessment(JSON.parse(response.output_text));
  const {
    verdict,
    spatial_analysis: rows,
    missing_information: questions,
  } = result;
  for (const row of rows) {
    const [available, required] = row.source_ids;
    const a = facts.get(available);
    const b = facts.get(required);
    if (
      row.source_ids.length !== 2 ||
      available === required ||
      !a ||
      !b ||
      row.available_mm !== a ||
      row.required_mm !== b
    ) {
      throw new Error("Unsupported measurement");
    }
    const check = compare([a, "mm"], [b, "mm"]);
    if (row.clearance_mm !== check.clearance_mm)
      throw new Error("Invalid clearance");
  }
  if (inspectionRequired && !verdict.requires_pro_inspection)
    throw new Error("Missing inspection warning");
  if (
    rows.some((row) => row.clearance_mm < 0) &&
    verdict.status !== "not_feasible"
  )
    throw new Error("Unreported shortfall");
  if (
    verdict.status === "feasible" &&
    (!rows.length || questions.length || verdict.requires_pro_inspection)
  )
    throw new Error("Unsupported fit");
  if (
    verdict.status === "needs_information" &&
    !questions.length &&
    !verdict.requires_pro_inspection
  )
    throw new Error("Missing follow-up question");
  return result;
}
