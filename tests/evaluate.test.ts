import { expect, it, vi } from "vitest";
import { POST } from "../src/app/api/evaluate/route";
import fixture from "../src/lib/fixtures/sectional.json";
import sample from "../src/lib/fixtures/request.json";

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
    expect((await response.json()).error).toContain("verdict");
  } finally {
    vi.doUnmock("../src/lib/fixtures/sectional.json");
  }
});
