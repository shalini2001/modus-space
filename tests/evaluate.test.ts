import { afterEach, beforeEach, expect, it, vi } from "vitest";
import sharp from "sharp";
import { maxFileBytes } from "../src/lib/uploads";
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

function post(body: string | FormData) {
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

function form() {
  const input = new FormData();
  input.set(
    "goal",
    "Will this cabinet fit? See https://example.invalid/product",
  );
  return input;
}

function synthetic(width = 30, height = 20) {
  return sharp({
    create: { width, height, channels: 3, background: "#91aa97" },
  });
}

function attach(
  input: FormData,
  field: string,
  bytes: Uint8Array,
  type = "image/png",
) {
  input.append(
    field,
    new Blob([new Uint8Array(bytes)], { type }),
    "private-name.png",
  );
}

it.each(["none", "roomPhoto", "floorPlan", "both"])(
  "accepts multipart fixture input with %s",
  async (choice) => {
    const input = form();
    if (choice === "roomPhoto" || choice === "both")
      attach(
        input,
        "roomPhoto",
        await synthetic().jpeg().toBuffer(),
        "image/jpeg",
      );
    if (choice === "floorPlan" || choice === "both")
      attach(input, "floorPlan", await synthetic().png().toBuffer());
    const response = await post(input);
    expect(await response.json()).toEqual(fixture);
    expect(response.headers.get("X-Assessment-Source")).toBe("fixture");
    expect(fetch).not.toHaveBeenCalled();
  },
);

it("sends labeled, oriented images without names or EXIF and keeps image-only dimensions unknown", async () => {
  const input = form();
  attach(input, "floorPlan", await synthetic().png().toBuffer());
  attach(
    input,
    "roomPhoto",
    await synthetic().withMetadata({ orientation: 6 }).jpeg().toBuffer(),
    "image/jpeg",
  );
  respond(JSON.stringify(unknown));
  const response = await post(input);
  expect(await response.json()).toEqual(unknown);
  const raw = String(vi.mocked(fetch).mock.calls[0][1]?.body);
  expect(raw).not.toContain("private-name");
  const body = JSON.parse(raw);
  expect(body.store).toBe(false);
  expect(body.text.format.schema).toEqual(schema);
  const [context, photoLabel, photo, planLabel, plan] = body.input[0].content;
  expect(JSON.parse(context.text)).toEqual({
    draft: { goal: input.get("goal") },
    measurements_mm: {},
    inspectionRequired: false,
  });
  expect(photoLabel.text).toBe("Room photo");
  expect(planLabel.text).toBe("Floor plan");
  for (const item of [photo, plan]) {
    expect(item.type).toBe("input_image");
    expect(item.image_url).toMatch(/^data:image\/jpeg;base64,/);
    const meta = await sharp(
      Buffer.from(item.image_url.split(",")[1], "base64"),
    ).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.width).toBe(item === photo ? 20 : 30);
  }
});

it("rejects invented clearances from unscaled plans", async () => {
  const input = form();
  attach(input, "floorPlan", await synthetic().png().toBuffer());
  respond(JSON.stringify(comparison(125, 50)));
  expect((await post(input)).status).toBe(502);
});

it("rejects invalid uploads even with the fixture fallback enabled", async () => {
  const input = form();
  attach(input, "roomPhoto", new Uint8Array([1, 2, 3]));
  const response = await post(input);
  expect(response.status).toBe(422);
  expect((await response.json()).error).toContain("Room photo");
});

it.each([
  "empty",
  "oversize",
  "unsupported",
  "spoofed",
  "truncated",
  "too wide",
  "too many pixels",
  "duplicate",
  "unknown",
  "not a file",
  "duplicate text",
  "long text",
])("rejects %s multipart evidence before inference", async (kind) => {
  vi.stubEnv("OPENAI_API_KEY", "synthetic-key");
  const input = form();
  const png = await synthetic().png().toBuffer();
  switch (kind) {
    case "empty":
      attach(input, "floorPlan", new Uint8Array());
      break;
    case "oversize":
      attach(input, "floorPlan", new Uint8Array(maxFileBytes + 1));
      break;
    case "unsupported":
      attach(input, "floorPlan", png, "application/pdf");
      break;
    case "spoofed":
      attach(input, "floorPlan", png, "image/jpeg");
      break;
    case "truncated":
      attach(input, "floorPlan", png.subarray(0, 45));
      break;
    case "too wide":
      attach(input, "floorPlan", await synthetic(8193, 1).png().toBuffer());
      break;
    case "too many pixels":
      attach(input, "floorPlan", await synthetic(5000, 4001).png().toBuffer());
      break;
    case "duplicate":
      attach(input, "floorPlan", png);
      attach(input, "floorPlan", png);
      break;
    case "unknown":
      attach(input, "other", png);
      break;
    case "not a file":
      input.set("roomPhoto", "https://example.invalid");
      break;
    case "duplicate text":
      input.append("goal", "replacement");
      break;
    case "long text":
      input.set("notes", "a".repeat(2001));
      break;
  }
  const response = await post(input);
  expect(response.status).toBe(422);
  expect(await response.text()).not.toContain("private-name");
  expect(fetch).not.toHaveBeenCalled();
});

it("bounds multipart bytes even without a Content-Length header", async () => {
  const input = form();
  attach(input, "roomPhoto", new Uint8Array(2 * maxFileBytes + 65536));
  const response = await post(input);
  expect(response.status).toBe(422);
  expect((await response.json()).error).toContain("too large");
});

const originalInputs = {
  goal: "Will a 1.2 m wide, 45 cm deep cabinet fit in my alcove?",
};
const width = { id: "alcove.width", value: "125 cm" };
const depth = { id: "alcove.depth", value: "40 cm" };
const send = (data: unknown) => post(JSON.stringify(data));

it("keeps width through partial answers, a depth shortfall and a correction", async () => {
  vi.stubEnv("OPENAI_API_KEY", "synthetic-key");
  vi.stubEnv("FIXTURE_MODE", "true");
  const first = await (await send(originalInputs)).json();
  expect(first.spatial_analysis).toEqual([]);
  const saved = { ...first.missing_information[0], ...width };
  const second = await (
    await send({
      originalInputs,
      previousAssessment: first,
      turn: 2,
      userAnswers: [width, { ...depth, value: " " }],
    })
  ).json();
  expect(second.spatial_analysis[0].clearance_mm).toBe(50);
  expect(second.missing_information).toEqual([first.missing_information[1]]);
  const third = await (
    await send({
      originalInputs,
      previousAssessment: second,
      turn: 3,
      userAnswers: [saved, depth],
    })
  ).json();
  expect(third.verdict.status).toBe("not_feasible");
  expect(third.spatial_analysis).toMatchObject([
    { clearance_mm: 50 },
    { clearance_mm: -50 },
  ]);
  expect(third.missing_information).toEqual([]);
  expect(third.recommendations.join(" ")).toContain("shallower");
  const fourth = await (
    await send({
      originalInputs,
      previousAssessment: third,
      turn: 4,
      userAnswers: [
        saved,
        { ...second.missing_information[0], value: "0.45 m" },
      ],
    })
  ).json();
  expect(fourth.verdict.summary).toContain("no margin");
  expect(fourth.spatial_analysis[1].clearance_mm).toBe(0);
  expect(fetch).not.toHaveBeenCalled();
});

const entry = { id: "entry.width", value: "80 cm" };
const follow = {
  originalInputs: sample,
  previousAssessment: fixture,
  turn: 2,
  userAnswers: [entry],
};
it.each([
  { turn: 1 },
  { turn: 2.1 },
  { previousAssessment: { ...fixture, extra: true } },
  { userAnswers: null },
  { userAnswers: [] },
  { userAnswers: [entry, entry] },
  { userAnswers: [width] },
  ...["", "0 cm", "80", "80 or 90 cm", "0.1 mm"].map((value) => ({
    userAnswers: [{ ...entry, value }],
  })),
])("rejects malformed follow-up %j before inference", async (patch) => {
  vi.stubEnv("OPENAI_API_KEY", "synthetic-key");
  expect((await send({ ...follow, ...patch })).status).toBe(422);
  expect(fetch).not.toHaveBeenCalled();
});

it("rechecks the delivery route without assuming a package width and keeps inspection", async () => {
  const previousAssessment = {
    ...fixture,
    verdict: { ...fixture.verdict, requires_pro_inspection: true },
  };
  const next = await (await send({ ...follow, previousAssessment })).json();
  expect(next.verdict.requires_pro_inspection).toBe(true);
  expect(next.missing_information.map((q: { id: string }) => q.id)).toEqual([
    "sofa.chaise",
    "package.width",
  ]);
  expect(next.spatial_analysis).toEqual(fixture.spatial_analysis);
});

it("sends original images and validated answers through Responses and retries invalid output", async () => {
  const first = await (await send(originalInputs)).json();
  const input = new FormData();
  input.set(
    "evaluation",
    JSON.stringify({
      originalInputs,
      previousAssessment: first,
      turn: 2,
      userAnswers: [width],
    }),
  );
  attach(input, "roomPhoto", await synthetic().png().toBuffer());
  const updated = {
    ...first,
    missing_information: first.missing_information.slice(1),
    spatial_analysis: [
      {
        axis: "width",
        available_mm: 1250,
        required_mm: 1200,
        clearance_mm: 50,
        source_ids: ["answer alcove.width #3 (125 cm)", "goal #1 (1.2 m)"],
      },
    ],
  };
  for (const output of [
    "broken",
    JSON.stringify({ ...updated, extra: true }),
    JSON.stringify({ ...updated, missing_information: [] }),
    JSON.stringify({
      ...updated,
      spatial_analysis: [{ ...updated.spatial_analysis[0], clearance_mm: 45 }],
    }),
  ]) {
    respond(output);
    expect((await post(input)).status).toBe(502);
  }
  respond(JSON.stringify(updated));
  expect(await (await post(input)).json()).toEqual(updated);
  const request = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body));
  expect(request.instructions).toContain("executing a Turn 2+ re-evaluation");
  expect(request.text.format).toMatchObject({ strict: true, schema });
  const [context, label, image] = request.input[0].content;
  expect(JSON.parse(context.text)).toMatchObject({
    draft: originalInputs,
    turn: 2,
    previousAssessment: first,
    userAnswers: [width],
    measurements_mm: { "answer alcove.width #3 (125 cm)": 1250 },
  });
  expect(label.text).toBe("Room photo");
  expect(image.type).toBe("input_image");
});

it("rejects dropped professional inspection on a live update", async () => {
  respond(JSON.stringify(unknown));
  const previousAssessment = {
    ...fixture,
    verdict: { ...fixture.verdict, requires_pro_inspection: true },
  };
  expect((await send({ ...follow, previousAssessment })).status).toBe(502);
});

it("uses accumulated measurements in the live Turn 3 request", async () => {
  const first = await (await send(originalInputs)).json();
  const saved = { ...first.missing_information[0], ...width };
  const second = await (
    await send({
      originalInputs,
      previousAssessment: first,
      turn: 2,
      userAnswers: [width],
    })
  ).json();
  second.spatial_analysis[0].source_ids = [
    "answer alcove.width #3 (125 cm)",
    "goal #1 (1.2 m)",
  ];
  const expected = {
    ...second,
    verdict: {
      ...second.verdict,
      status: "not_feasible",
      summary: "The new depth is 50 mm short.",
    },
    missing_information: [],
    spatial_analysis: [
      ...second.spatial_analysis,
      {
        axis: "depth",
        available_mm: 400,
        required_mm: 450,
        clearance_mm: -50,
        source_ids: ["answer alcove.depth #4 (40 cm)", "goal #2 (45 cm)"],
      },
    ],
    risks_and_constraints: ["The cabinet projects beyond the alcove."],
    recommendations: ["Choose a shallower cabinet."],
  };
  respond(JSON.stringify(expected));
  const response = await send({
    originalInputs,
    previousAssessment: second,
    turn: 3,
    userAnswers: [saved, depth],
  });
  expect(await response.json()).toEqual(expected);
  const request = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body));
  expect(JSON.parse(request.input)).toMatchObject({
    turn: 3,
    previousAssessment: second,
    userAnswers: [saved, depth],
  });
});
