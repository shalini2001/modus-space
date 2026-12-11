import { describe, expect, it } from "vitest";
import { initialAssessment, reevaluation } from "../src/server/prompts";
import fixture from "../src/lib/fixtures/sectional.json";
import { compare } from "../src/lib/clearance";

const previous = initialAssessment(fixture);

describe.each([
  ["Turn 1", initialAssessment],
  ["Turn 2+", (input: unknown) => reevaluation(input, previous, [])],
] as const)("%s", (_, parse) => {
  it("accepts the fixture without changing it", () => {
    expect(parse(structuredClone(fixture))).toEqual(fixture);
  });

  for (const key of Object.keys(fixture)) {
    it("requires " + key, () => {
      const candidate: Record<string, unknown> = { ...fixture };
      delete candidate[key];
      expect(() => parse(candidate)).toThrow(key);
    });
  }

  it.each([
    [{ extra: true }, "additional"],
    [{ verdict: { ...fixture.verdict, status: "maybe" } }, "status"],
    [
      { verdict: { ...fixture.verdict, requires_pro_inspection: 0 } },
      "requires_pro_inspection",
    ],
    [{ verdict: { ...fixture.verdict, extra: 1 } }, "verdict"],
    [
      {
        spatial_analysis: [{ ...fixture.spatial_analysis[0], axis: "length" }],
      },
      "axis",
    ],
    [
      {
        spatial_analysis: [
          { ...fixture.spatial_analysis[0], available_mm: "4200" },
        ],
      },
      "available_mm",
    ],
    [
      {
        spatial_analysis: [{ ...fixture.spatial_analysis[0], source_ids: [4] }],
      },
      "source_ids",
    ],
    [{ risks_and_constraints: "none" }, "risks_and_constraints"],
    [{ missing_information: [{ id: "missing" }] }, "question"],
    [
      {
        missing_information: [
          { ...fixture.missing_information[0], answer_type: "integer" },
        ],
      },
      "answer_type",
    ],
    [
      {
        missing_information: [
          ...fixture.missing_information,
          fixture.missing_information[0],
        ],
      },
      "unique",
    ],
    [{ recommendations: [false] }, "recommendations"],
  ] as const)("rejects %j", (patch, path) => {
    expect(() => parse({ ...fixture, ...patch })).toThrow(path);
  });
});

it("omits comparisons for unknown dimensions", () => {
  expect(
    initialAssessment({ ...fixture, spatial_analysis: [] }).spatial_analysis,
  ).toEqual([]);
});

it("retains unresolved questions and the last valid response after a failed update", () => {
  const partial = {
    ...fixture,
    missing_information: fixture.missing_information.slice(1),
  };
  const resolved = ["entry.width"];
  let current = reevaluation(partial, previous, resolved);
  expect(current.missing_information.map((q) => q.id)).toEqual(["sofa.chaise"]);
  for (const missing_information of [[], null]) {
    expect(() => {
      current = reevaluation({ ...partial, missing_information }, current, []);
    }).toThrow();
    expect(current).toEqual(partial);
  }
});

it("keeps an inspection flag across a dimensional update", () => {
  const hazard = {
    ...fixture,
    verdict: { ...fixture.verdict, requires_pro_inspection: true },
    risks_and_constraints: [
      "A potentially load-bearing wall needs inspection.",
    ],
  };
  const first = initialAssessment({ ...hazard, spatial_analysis: [] });
  expect(() => reevaluation(fixture, first, [])).toThrow("inspection");
  expect(reevaluation(hazard, first, []).verdict.requires_pro_inspection).toBe(
    true,
  );
});

it("checks the sectional width against the sample measurements", () => {
  expect(fixture.spatial_analysis[0]).toMatchObject(
    compare([4.2, "m"], [330, "cm"]),
  );
});

it.each([
  [119, -10],
  [120, 0],
  [125, 50],
])("compares %i cm with 1.2 m", (cm, expected) => {
  expect(compare([cm, "cm"], [1.2, "m"]).clearance_mm).toBe(expected);
});

it("keeps the partial Turn 2 checklist stable when the model changes a pending answer type", () => {
  const remaining = {
    ...fixture.missing_information[1],
    answer_type: "measurement",
  };
  expect(() =>
    reevaluation({ ...fixture, missing_information: [remaining] }, previous, [
      "entry.width",
    ]),
  ).toThrow("sofa.chaise");
});
