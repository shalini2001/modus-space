import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "../src/app/api/evaluate/route";
import schema from "../src/lib/schema/assessment.v1.schema.json";
import fixture from "../src/lib/fixtures/sectional.json";
import sample from "../src/lib/fixtures/request.json";

beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY", "");
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function post(body: string) {
  return POST(
    new Request("http://localhost/api/evaluate", { method: "POST", body }),
  );
}

it.each([sample, { goal: "Try a cabinet" }])(
  "returns the fixed sample for %j",
  async (input) => {
    const response = await post(JSON.stringify(input));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(fixture);
    expect(response.headers.get("X-Assessment-Source")).toBe("fixture");
    expect(fetch).not.toHaveBeenCalled();
  },
);

it.each(["{", "null", "{}", '{"goal":" "}', '{"goal":"test","notes":1}'])(
  "rejects %s",
  async (body) => {
    expect((await post(body)).status).toBe(422);
  },
);

it("keeps malformed fixture output out of successful responses", async () => {
  vi.resetModules();
  vi.doMock("../src/lib/fixtures/sectional.json", () => ({
    default: { ...fixture, verdict: null },
  }));
  try {
    const route = await import("../src/app/api/evaluate/route");
    const response = await route.POST(
      new Request("http://localhost/api/evaluate", {
        method: "POST",
        body: JSON.stringify(sample),
      }),
    );
    expect(response.status).toBe(502);
    expect((await response.json()).error).toBe(
      "Could not verify the assessment.",
    );
  } finally {
    vi.doUnmock("../src/lib/fixtures/sectional.json");
  }
});

const cabinet = { goal: "Will my cabinet fit?", notes: "1.2 m wide cabinet" };

function respond(text: string, status = "completed", refusal = false) {
  vi.stubEnv("OPENAI_API_KEY", "synthetic-key");
  vi.stubEnv("OPENAI_MODEL", "test-model");
  vi.mocked(fetch).mockResolvedValueOnce(
    Response.json({
      object: "response",
      status,
      output: [
        {
          type: "message",
          role: "assistant",
          status: "completed",
          content: refusal
            ? [{ type: "refusal", refusal: "private" }]
            : [{ type: "output_text", text, annotations: [] }],
        },
      ],
    }),
  );
}

function comparison(cm: number, clearance: number) {
  return {
    ...fixture,
    verdict: {
      status: clearance < 0 ? "not_feasible" : "needs_information",
      summary: "Check installation space.",
      requires_pro_inspection: false,
    },
    spatial_analysis: [
      {
        axis: "width",
        available_mm: cm * 10,
        required_mm: 1200,
        clearance_mm: clearance,
        source_ids: [`dimensions #2 (${cm} cm)`, "notes #1 (1.2 m)"],
      },
    ],
  };
}

it.each([
  [119, -10],
  [120, 0],
  [125, 50],
])(
  "validates a %i cm opening through the Responses SDK",
  async (cm, clearance) => {
    const draft = { ...cabinet, dimensions: `${cm} cm opening` };
    const expected = comparison(cm, clearance);
    respond(JSON.stringify(expected));
    const response = await post(JSON.stringify(draft));
    expect(response.headers.get("X-Assessment-Source")).toBe("openai");
    expect(await response.json()).toEqual(expected);
    const [url, options] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toBe("https://api.openai.com/v1/responses");
    const body = JSON.parse(String(options?.body));
    expect(body).toMatchObject({
      model: "test-model",
      store: false,
      text: {
        format: { type: "json_schema", strict: true, name: "assessment_v1" },
      },
    });
    expect(body.text.format.schema).toEqual(schema);
    expect(JSON.parse(body.input).draft).toEqual(draft);
    expect(body.instructions).not.toContain(draft.goal);
  },
);

const unknown = { ...fixture, spatial_analysis: [] };

it("accepts open questions without inventing dimensions", async () => {
  respond(JSON.stringify(unknown));
  expect(await (await post(JSON.stringify(cabinet))).json()).toEqual(unknown);
});

it.each([
  ["invalid JSON", "private", "completed", false],
  [
    "invalid schema",
    JSON.stringify({ ...unknown, extra: true }),
    "completed",
    false,
  ],
  ["incomplete", JSON.stringify(unknown), "incomplete", false],
  ["refusal", "", "completed", true],
  ["unsupported sources", JSON.stringify(fixture), "completed", false],
  ["bad arithmetic", JSON.stringify(comparison(125, 49)), "completed", false],
] as const)(
  "rejects %s without substituting a sample",
  async (_, text, status, refusal) => {
    respond(text, status, refusal);
    const response = await post(
      JSON.stringify({ ...cabinet, dimensions: "125 cm" }),
    );
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: "Could not verify the assessment.",
    });
  },
);

it("requires inspection for wall removal even with room dimensions", async () => {
  const draft = JSON.stringify({
    goal: "Remove a load-bearing wall",
    dimensions: "4 m",
  });
  respond(JSON.stringify(unknown));
  expect((await post(draft)).status).toBe(502);
  const safe = {
    ...unknown,
    verdict: { ...unknown.verdict, requires_pro_inspection: true },
  };
  respond(JSON.stringify(safe));
  expect(await (await post(draft)).json()).toEqual(safe);
});

it("allows retry after an upstream failure without exposing its contents", async () => {
  vi.stubEnv("OPENAI_API_KEY", "synthetic-key");
  vi.mocked(fetch).mockResolvedValueOnce(
    new Response("private", { status: 429 }),
  );
  const response = await post(JSON.stringify(cabinet));
  expect(response.status).toBe(502);
  expect(await response.text()).not.toContain("private");
  respond(JSON.stringify(unknown));
  expect((await post(JSON.stringify(cabinet))).status).toBe(200);
});

it("maps SDK timeouts to a retryable gateway timeout", async () => {
  vi.stubEnv("OPENAI_API_KEY", "synthetic-key");
  vi.mocked(fetch).mockRejectedValueOnce(
    new DOMException("timeout", "AbortError"),
  );
  expect((await post(JSON.stringify(cabinet))).status).toBe(504);
});

it("keeps contradictory widths open for clarification", async () => {
  const conflict = {
    ...unknown,
    missing_information: [
      {
        id: "opening.width",
        question: "Is the usable opening 119 or 125 cm?",
        answer_type: "measurement",
      },
    ],
  };
  respond(JSON.stringify(conflict));
  const response = await post(
    JSON.stringify({
      ...cabinet,
      dimensions: "119 cm wide, possibly 125 cm wide",
    }),
  );
  expect(await response.json()).toEqual(conflict);
});

it.each([
  { ...unknown, verdict: { ...unknown.verdict, status: "feasible" } },
  { ...comparison(119, -10), verdict: unknown.verdict },
])("rejects unsupported verdicts", async (output) => {
  respond(JSON.stringify(output));
  expect(
    (await post(JSON.stringify({ ...cabinet, dimensions: "119 cm" }))).status,
  ).toBe(502);
});
