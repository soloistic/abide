import { expect, test, type Page } from "@playwright/test";
import { dateKey, seedReflection, signIn, withDatabase } from "./fixtures";

function monthLabel(date = new Date()) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(new Date(`${dateKey(date)}T00:00:00.000Z`));
}

async function resetReflections() {
  await withDatabase((client) => client.query('DELETE FROM "FruitReflection"'));
}

async function fillReflectionForm(
  page: Page,
  values: {
    journalText: string;
    lessonLearned: string;
    prayerNote?: string;
    scriptureRef?: string;
  },
) {
  await page.locator('textarea[name="journalText"]').fill(values.journalText);
  await page.getByLabel("Love").check();
  await page.getByLabel("Peace").check();
  await page.locator('input[name="scriptureRef"]').fill(values.scriptureRef ?? "");
  await page.locator('textarea[name="lessonLearned"]').fill(values.lessonLearned);
  await page.locator('textarea[name="prayerNote"]').fill(values.prayerNote ?? "");
}

test.beforeEach(async () => {
  await resetReflections();
});

test("covers the reflection lifecycle across routes and server actions", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login\?next=%2F$/);

  await signIn(page);

  await expect(
    page.getByRole("heading", { name: "How is God changing you?" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Your reflection is still open." }),
  ).toBeVisible();
  await expect(
    page.getByText("Recent reflections will gather here"),
  ).toBeVisible();

  await page.getByRole("link", { name: "Reflect on today" }).click();
  await expect(
    page.getByRole("heading", { name: "Notice what is growing." }),
  ).toBeVisible();

  await page
    .locator('textarea[name="journalText"]')
    .evaluate((field) => field.removeAttribute("minlength"));
  await page
    .locator('textarea[name="lessonLearned"]')
    .evaluate((field) => field.removeAttribute("minlength"));
  await page.locator('textarea[name="journalText"]').fill("Brief");
  await page.locator('textarea[name="lessonLearned"]').fill("Few");
  await page.getByRole("button", { name: "Save today’s reflection" }).click();

  await expect(
    page.getByText("A few details need your attention."),
  ).toBeVisible();
  await expect(
    page.getByText("Write a little more about what happened today."),
  ).toBeVisible();
  await expect(
    page.getByText("Choose at least one fruit that was present."),
  ).toBeVisible();
  await expect(
    page.getByText("Share a little about what God is teaching you."),
  ).toBeVisible();

  await seedReflection();
  await fillReflectionForm(page, {
    journalText: "I noticed love and peace in a hard conversation today.",
    scriptureRef: "Galatians 5:22-23",
    lessonLearned: "God is teaching me to listen before I answer.",
    prayerNote: "Help me carry that peace into tomorrow.",
  });
  await page.getByRole("button", { name: "Save today’s reflection" }).click();

  await expect(
    page.getByText("Today’s reflection already exists. Open it from the dashboard."),
  ).toBeVisible();

  await resetReflections();
  await page.goto("/reflections/new");
  await fillReflectionForm(page, {
    journalText: "I noticed love and peace in a hard conversation today.",
    scriptureRef: "Galatians 5:22-23",
    lessonLearned: "God is teaching me to listen before I answer.",
    prayerNote: "Help me carry that peace into tomorrow.",
  });
  await page.getByRole("button", { name: "Save today’s reflection" }).click();

  await expect(page).toHaveURL(/\/reflections\/(?!new$)[^/]+$/);
  const detailUrl = page.url();
  await expect(
    page.getByRole("heading", { name: "A moment of growth." }),
  ).toBeVisible();
  await expect(page.getByText("I noticed love and peace")).toBeVisible();
  await expect(page.getByText("Rooted in")).toBeVisible();
  await expect(page.getByText("Galatians 5:22-23")).toBeVisible();

  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(
    page.getByRole("heading", { name: "You made space to reflect." }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Read today’s reflection" }),
  ).toBeVisible();

  await page.goto("/reflections/new");
  await expect(page).toHaveURL(detailUrl);

  await page.getByRole("link", { name: "Edit reflection" }).click();
  await page
    .locator('textarea[name="journalText"]')
    .fill("Updated: love and peace were present in a hard conversation today.");
  await page
    .locator('textarea[name="lessonLearned"]')
    .fill("God is teaching me to listen with patience before I answer.");
  const journal = page.locator('textarea[name="journalText"]');
  const editedJournal = await journal.inputValue();
  await journal.evaluate((field) => field.removeAttribute("minlength"));
  await journal.fill("Brief");
  await page.getByRole("button", { name: "Update reflection" }).click();
  await expect(page.getByText("Write a little more about what happened today.")).toBeVisible();
  await expect(journal).toHaveValue("Brief");
  await journal.fill(editedJournal);
  await page.getByRole("button", { name: "Update reflection" }).click();

  await expect(page).toHaveURL(detailUrl);
  await expect(page.getByText("Updated: love and peace")).toBeVisible();
  await expect(
    page.getByText("listen with patience before I answer"),
  ).toBeVisible();

  await page.goto("/reflections/timeline");
  await expect(page.getByText("1 reflection found")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: monthLabel() }),
  ).toBeVisible();
  await expect(page.getByText("Updated: love and peace")).toBeVisible();

  await page.goto(detailUrl);
  await page.getByRole("link", { name: "Delete reflection" }).click();

  await expect(page).toHaveURL(/\/reflections\/[^/]+\/delete$/);
  await expect(
    page.getByRole("heading", { name: "Let go of this reflection?" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Yes, delete this reflection" })
    .click();

  await expect(page).toHaveURL("/");
  await expect(
    page.getByRole("heading", { name: "Your reflection is still open." }),
  ).toBeVisible();
  await expect(
    page.getByText("Recent reflections will gather here"),
  ).toBeVisible();
  await withDatabase(async (client) => {
    const result = await client.query('SELECT COUNT(*)::int AS count FROM "FruitReflection"');
    expect(result.rows[0].count).toBe(0);
  });
});

test.describe("without client-side JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("saves a reflection through the progressive-enhancement form", async ({
    page,
  }) => {
    await signIn(page, "/reflections/new");
    await fillReflectionForm(page, {
      journalText: "Peace was present while I made room to listen today.",
      lessonLearned: "God is teaching me to stay attentive in ordinary moments.",
    });
    await page.locator('select[name="focusFruit"]').selectOption("PEACE");
    await page.getByRole("button", { name: "Save today’s reflection" }).click();

    await expect(page).toHaveURL(/\/reflections\/(?!new$)[^/]+$/);
    await expect(
      page.getByRole("heading", { name: "A moment of growth." }),
    ).toBeVisible();
    await expect(page.getByText("Peace was present")).toBeVisible();
    await expect(page.getByText("Guided by a focus on Peace")).toBeVisible();

    await page.getByRole("link", { name: "Delete reflection" }).click();
    await expect(
      page.getByRole("heading", { name: "Let go of this reflection?" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Yes, delete this reflection" })
      .click();

    await expect(page).toHaveURL("/");
    await expect(
      page.getByRole("heading", { name: "Your reflection is still open." }),
    ).toBeVisible();
  });
});

test("shows focus prompts and saves and clears a guided focus", async ({ page }) => {
  await signIn(page, "/reflections/new");
  const focus = page.locator('select[name="focusFruit"]');
  await focus.selectOption("PEACE");
  await expect(page.getByText("Prompts for Peace")).toBeVisible();
  await fillReflectionForm(page, {
    journalText: "Peace was present while I made room to listen today.",
    lessonLearned: "I learned to stay attentive in ordinary moments.",
  });
  await page.getByRole("button", { name: "Save today’s reflection" }).click();
  const guidedBy = page.getByText("Guided by a focus on Peace");
  await expect(guidedBy).toBeVisible();

  const detailUrl = page.url();
  await page.getByRole("link", { name: "Edit reflection" }).click();
  await expect(focus).toHaveValue("PEACE");
  await expect(page.getByText("Prompts for Peace")).toBeVisible();
  await focus.selectOption("");
  await page.getByRole("button", { name: "Update reflection" }).click();
  await expect(page).toHaveURL(detailUrl);
  await expect(guidedBy).toHaveCount(0);
});
