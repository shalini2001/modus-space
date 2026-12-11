import sectional from "../../../lib/fixtures/sectional.json";
import { initialAssessment } from "../../../server/prompts";

export async function POST(request: Request) {
  const input = await request.json().catch(() => null);
  if (typeof input?.goal !== "string" || !input.goal.trim()) {
    return Response.json(
      { error: "Describe what you want to check." },
      { status: 422 },
    );
  }
  if (
    Object.keys(input).some(
      (key) =>
        !["goal", "dimensions", "notes"].includes(key) ||
        typeof input[key] !== "string" ||
        input[key].length > 2000,
    )
  ) {
    return Response.json(
      { error: "Use only text fields up to 2,000 characters each." },
      { status: 422 },
    );
  }

  try {
    return Response.json(initialAssessment(sectional));
  } catch (error) {
    const detail =
      error instanceof Error ? error.message : "Invalid assessment";
    return Response.json({ error: detail }, { status: 502 });
  }
}
