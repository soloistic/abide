import { expect, test } from "@playwright/test";
import { MAX_TESTIMONY_SOURCES } from "../../lib/testimony";
import { seedReflection, signIn, withDatabase } from "./fixtures";

async function resetJournal() {
  await withDatabase((client) =>
    client.query(
      'DELETE FROM "TestimonyDraft"; DELETE FROM "FruitReflection";',
    ),
  );
}

test.beforeEach(async () => {
  await resetJournal();
});

test("gathers reflections into an editable private draft", async ({
  page,
}) => {
  const sourceId = await seedReflection();
  await signIn(page, "/testimonies/new");

  await page.locator('input[name="reflectionIds"]').first().check();
  await page.locator('input[name="theme"]').fill("learning patience");
  await page.getByRole("button", { name: "Gather into a draft" }).click();

  await expect(page).toHaveURL(/\/testimonies\/(?!new$)[^/]+$/);
  const draftUrl = page.url();
  await expect(
    page.getByRole("heading", { name: "learning patience" }),
  ).toBeVisible();
  await expect(page.getByText("Private draft")).toBeVisible();
  await expect(page.locator('textarea[name="body"]')).toHaveValue(
    /God is teaching me to listen before I answer/,
  );
  await expect(
    page.getByRole("heading", { name: "Linked reflections" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /God is teaching me to listen/ }),
  ).toBeVisible();

  const title = page.locator('input[name="title"]');
  await title.fill(" ");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Give this draft a title.")).toBeVisible();
  await expect(title).toHaveValue(" ");

  await page.locator('input[name="title"]').fill("A story of listening");
  await page
    .locator('textarea[name="body"]')
    .fill("In my own words: listening became a form of love.");
  await page.getByRole("button", { name: "Save draft" }).click();

  await expect(page).toHaveURL(draftUrl);
  await expect(
    page.getByRole("heading", { name: "A story of listening" }),
  ).toBeVisible();
  await expect(page.locator('textarea[name="body"]')).toHaveValue(
    "In my own words: listening became a form of love.",
  );

  await withDatabase((client) =>
    client.query('DELETE FROM "FruitReflection" WHERE "id" = $1', [sourceId]),
  );
  await page.reload();
  await expect(page.getByText(/One linked reflection has been removed/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "A story of listening" })).toBeVisible();
  await expect(page.locator('textarea[name="body"]')).toHaveValue(
    "In my own words: listening became a form of love.",
  );

  await page.getByRole("link", { name: "Delete draft" }).click();
  await expect(page).toHaveURL(/\/testimonies\/[^/]+\/delete$/);
  await expect(
    page.getByRole("heading", { name: "Let go of this draft?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Yes, delete this draft" }).click();

  await expect(page).toHaveURL("/testimonies");
  await expect(page.getByText("No drafts yet.")).toBeVisible();
});

test.describe("without client-side JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("gathers a draft through the progressive-enhancement form", async ({
    page,
  }) => {
    await seedReflection();
    await signIn(page, "/testimonies/new");

    await page.locator('input[name="reflectionIds"]').first().check();
    await page.locator('input[name="theme"]').fill("learning patience");
    await page.getByRole("button", { name: "Gather into a draft" }).click();

    await expect(page).toHaveURL(/\/testimonies\/(?!new$)[^/]+$/);
    await expect(
      page.getByRole("heading", { name: "learning patience" }),
    ).toBeVisible();
    await expect(page.locator('textarea[name="body"]')).toHaveValue(
      /God is teaching me to listen before I answer/,
    );
  });
});

test("shows an empty source list and rejects out-of-bounds selections", async ({ page }) => {
  await signIn(page, "/testimonies/new");
  await expect(page.getByText("There are no reflections to gather yet.")).toBeVisible();
  const gather = page.getByRole("button", { name: "Gather into a draft" });
  await expect(gather).toHaveCount(0);

  for (let day = 1; day <= MAX_TESTIMONY_SOURCES + 1; day++) {
    await seedReflection({ date: `2024-01-${String(day).padStart(2, "0")}` });
  }
  await page.reload();
  await gather.click();
  await expect(page.getByText("Choose at least one reflection to gather into this draft.")).toBeVisible();
  const choices = page.locator('input[name="reflectionIds"]');
  await expect(choices).toHaveCount(MAX_TESTIMONY_SOURCES + 1);
  for (const choice of await choices.all()) {
    await choice.check();
  }
  await gather.click();
  await expect(page.getByText(/Keep this draft to \d+ reflections or fewer/)).toBeVisible();
  await expect(page).toHaveURL("/testimonies/new");
});
