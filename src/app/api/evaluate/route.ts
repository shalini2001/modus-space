import OpenAI from "openai";
import { assess, liveEnabled } from "../../../server/turn-one";
import { InputError, submission } from "../../../server/submission";

export async function POST(request: Request) {
  let input;
  try {
    input = await submission(request);
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof InputError
            ? error.message
            : "Check the submission format and try again.",
      },
      { status: 422 },
    );
  }

  try {
    return Response.json(
      await assess(input.draft, input.images, input.update),
      {
        headers: {
          "X-Assessment-Source": liveEnabled() ? "openai" : "fixture",
        },
      },
    );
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
