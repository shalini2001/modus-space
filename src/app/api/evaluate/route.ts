import OpenAI from "openai";
import { assess, liveEnabled } from "../../../server/turn-one";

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
    return Response.json(await assess(input), {
      headers: { "X-Assessment-Source": liveEnabled() ? "openai" : "fixture" },
    });
  } catch (error) {
    const timeout = error instanceof OpenAI.APIConnectionTimeoutError;
    return Response.json(
      {
        error: timeout
          ? "The assessment timed out."
          : "Could not verify the assessment.",
      },
      { status: timeout ? 504 : 502 },
    );
  }
}
