import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

const cabinet = "Will a 1.2 m wide, 45 cm deep cabinet fit in my alcove?";
const product = "https://example.invalid/cabinet";

async function syntheticImage() {
  return {
    name: "unscaled.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 64, height: 48, channels: 3, background: "#ddd" },
    })
      .png()
      .toBuffer(),
  };
}

async function submitCabinet(page: Page, notes = "") {
  await page.goto("/");
  await page.getByLabel("What would you like to check?").fill(cabinet);
  await page.getByLabel("Room dimensions").clear();
  await page.getByLabel("Product specs or notes").fill(notes);
  await page.getByLabel(/^Room photo/).setInputFiles(await syntheticImage());
  await page.getByRole("button", { name: /View sample assessment/ }).click();
  await expect(page.getByText("Turn 1 · Sample assessment")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "More information needed" }),
  ).toBeVisible();
  await expect(page.getByText("No confirmed comparison yet.")).toBeVisible();
  return {
    width: page.getByLabel(/usable width/),
    depth: page.getByLabel(/usable depth/),
    update: page.getByRole("button", { name: "Re-evaluate" }),
  };
}

for (const failure of ["malformed success", "timeout"] as const) {
  test(`partial answers survive a ${failure} and retry updates the verdict`, async ({
    page,
  }) => {
    const { width, depth, update } = await submitCabinet(page);
    await expect(depth).toBeVisible();
    await width.fill("125 cm");
    await update.click();

    const alert = page
      .getByRole("region", { name: "Room fit assessment" })
      .getByRole("alert");
    const turn = page.getByText("Turn 2 · Sample assessment");
    const spare = page.getByText("width · 50 mm clearance", { exact: true });
    await expect(turn).toBeVisible();
    await expect(spare).toBeVisible();
    await expect(width).toBeHidden();
    await expect(depth).toHaveValue("");
    await depth.fill("40 cm");

    const malformed = failure === "malformed success";
    await page.route(
      "**/api/evaluate",
      (route) =>
        route.fulfill(
          malformed
            ? {
                status: 200,
                headers: { "X-Assessment-Source": "fixture" },
                json: { verdict: null },
              }
            : { status: 504, json: { error: "The assessment timed out." } },
        ),
      { times: 1 },
    );
    await update.click();
    await expect(alert).toContainText(
      malformed
        ? "Could not verify the assessment."
        : "The assessment timed out.",
    );
    await expect(turn).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "More information needed" }),
    ).toBeVisible();
    await expect(spare).toBeVisible();
    await expect(depth).toHaveValue("40 cm");

    await update.click();
    await expect(page.getByText("Turn 3 · Sample assessment")).toBeVisible();
    await expect(alert).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Not feasible" }),
    ).toBeVisible();
    await expect(spare).toBeVisible();
    await expect(page.getByText("depth · -50 mm clearance")).toBeVisible();
    await expect(page.getByText("Choose a shallower cabinet.")).toBeVisible();
    await expect(page.getByText("No open questions.")).toBeVisible();
    await page.getByText("Review or correct answers (2)").click();
    await expect(width).toHaveValue("125 cm");
    await expect(depth).toHaveValue("40 cm");
  });
}

test("a dimensional fit cannot clear a structural inspection", async ({
  page,
}) => {
  const { width, depth, update } = await submitCabinet(
    page,
    "Installation involves removing a potentially load-bearing wall.",
  );
  const warning = page.getByText(
    "Arrange a professional inspection before proceeding.",
  );
  const referral = page.getByText(
    "Obtain licensed professional sign-off before proceeding.",
  );
  await expect(warning).toBeVisible();
  await expect(referral).toBeVisible();
  await width.fill("125 cm");
  await depth.fill("50 cm");
  await update.click();
  await expect(page.getByText("Turn 2 · Sample assessment")).toBeVisible();
  await expect(page.getByText("No open questions.")).toBeVisible();
  await expect(page.getByText(/ · 50 mm clearance$/)).toHaveCount(2);
  await expect(
    page.getByRole("heading", { name: "More information needed" }),
  ).toBeVisible();
  await expect(warning).toBeVisible();
  await expect(referral).toBeVisible();
  await expect(
    page.getByText("This assessment does not provide professional approval."),
  ).toBeVisible();
});

test("an exact fit discloses zero margin and unverified installation space", async ({
  page,
}) => {
  const { width, depth, update } = await submitCabinet(page);
  await width.fill("120 cm");
  await depth.fill("0.5 m");
  await update.click();
  await expect(page.getByText("Turn 2 · Sample assessment")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Feasible", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("width · Exact fit, no margin")).toBeVisible();
  await expect(
    page.getByText("Installation space and delivery access remain unverified."),
  ).toBeVisible();
});

test("text-only submission and recovery from an unsupported plan", async ({
  page,
}) => {
  await page.goto("/");
  const goal = page.getByLabel("What would you like to check?");
  const dimensions = page.getByLabel("Room dimensions");
  const notes = page.getByLabel("Product specs or notes");
  const photo = page.getByLabel(/^Room photo/);
  const plan = page.getByLabel(/^Floor plan/);
  const submit = page.getByRole("button", { name: /View sample assessment/ });
  await goal.fill(cabinet);
  await dimensions.clear();
  await notes.clear();
  await submit.click();
  await expect(page.getByText("No confirmed comparison yet.")).toBeVisible();

  await goal.fill("Will a sectional sofa fit in my living room?");
  await dimensions.fill("4.2 m wide × 3.6 m deep");
  await notes.fill("330 cm wide sectional https://example.invalid/sofa");
  await photo.setInputFiles(await syntheticImage());
  await plan.setInputFiles({
    name: "plan.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4"),
  });
  await submit.click();
  await expect(
    page.getByText(/Floor plan must be a JPEG or PNG/),
  ).toBeVisible();
  await expect(goal).toHaveValue(
    "Will a sectional sofa fit in my living room?",
  );
  await expect(dimensions).toHaveValue("4.2 m wide × 3.6 m deep");
  await expect(notes).toHaveValue(
    "330 cm wide sectional https://example.invalid/sofa",
  );
  await expect(photo).toHaveValue(/unscaled\.png$/);
  await plan.setInputFiles({ ...(await syntheticImage()), name: "plan.png" });
  await page.getByRole("button", { name: /Retry/ }).click();
  await expect(page.getByText("width · 900 mm clearance")).toBeVisible();
  await expect(
    page.getByRole("alert").filter({ hasText: /Floor plan/ }),
  ).toHaveCount(0);
});

test("unscaled evidence and conflicting widths leave usable width open", async ({
  page,
}) => {
  const { width } = await submitCabinet(page, product);
  await expect(width).toBeVisible();
  await page
    .getByLabel("Room dimensions")
    .fill("Usable width 119 cm or 125 cm");
  const response = page.waitForResponse("**/api/evaluate");
  await page.getByRole("button", { name: /View sample assessment/ }).click();
  expect(await (await response).json()).toMatchObject({
    verdict: { status: "needs_information" },
    spatial_analysis: [],
    missing_information: expect.arrayContaining([
      expect.objectContaining({ id: "alcove.width" }),
    ]),
  });
  await expect(width).toBeVisible();
  await expect(page.getByText("No confirmed comparison yet.")).toBeVisible();
});
