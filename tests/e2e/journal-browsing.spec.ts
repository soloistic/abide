import { expect, test } from "@playwright/test";
import { PRAYER_REVISIT_AFTER_DAYS } from "../../lib/prayer-invitations";
import { TIMELINE_PAGE_SIZE } from "../../lib/timeline-filters";
import { seedReflection, signIn, withDatabase } from "./fixtures";

test.beforeEach(async () => {
  await withDatabase((client) => client.query('DELETE FROM "FruitReflection"'));
});

test("gathers prayer notes and invites a revisit of the oldest eligible prayer", async ({
  page,
}) => {
  await signIn(page, "/prayers");
  await expect(page.getByText("No prayers gathered yet.")).toBeVisible();

  const today = new Date();
  function daysAgo(days: number) {
    const date = new Date(today);
    date.setUTCDate(date.getUTCDate() - days);
    return date.toISOString().slice(0, 10);
  }

  await seedReflection({ date: daysAgo(0), prayerNote: "Prayer for today" });
  await seedReflection({ date: daysAgo(1), prayerNote: "   " });
  await seedReflection({ date: daysAgo(2) });
  await page.reload();

  const revisitLink = page.getByRole("link", { name: /Revisit the reflection/ });
  await expect(page.getByText("1 prayer carried with you")).toBeVisible();
  await expect(revisitLink).toHaveCount(0);

  const oldest = await seedReflection({
    date: daysAgo(PRAYER_REVISIT_AFTER_DAYS + 2),
    prayerNote: "Oldest prayer",
  });
  await seedReflection({
    date: daysAgo(PRAYER_REVISIT_AFTER_DAYS + 1),
    prayerNote: "Another prayer ready to revisit",
  });
  await page.reload();

  await expect(page.getByText("3 prayers carried with you")).toBeVisible();
  await expect(revisitLink).toHaveAttribute("href", `/reflections/${oldest}`);
  await revisitLink.click();
  await expect(page).toHaveURL(`/reflections/${oldest}`);
  await expect(page.getByText("Oldest prayer", { exact: true })).toBeVisible();
});

test("shows trends, growth highlights and Scripture on the populated dashboard", async ({
  page,
}) => {
  for (const day of ["01", "02", "03"]) {
    await seedReflection({ date: `2024-01-${day}`, fruits: ["LOVE"] });
  }
  await signIn(page);

  const trends = page.getByRole("region", {
    name: "Fruit appearing in your reflections",
  });
  await expect(trends.getByText("Love", { exact: true })).toBeVisible();
  await expect(page.getByText("Love keeps appearing", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Recent reflections" })
      .getByRole("link", { name: /Rooted in Galatians 5:22-23/ }),
  ).toHaveCount(3);
});

test("filters, groups and paginates the timeline", async ({ page }) => {
  for (let day = 1; day <= TIMELINE_PAGE_SIZE + 1; day++) {
    await seedReflection({
      date: `2024-02-${String(day).padStart(2, "0")}`,
      journalText: "Listening to my neighbour",
      lessonLearned: `Listening reflection ${day}`,
      fruits: ["LOVE"],
    });
  }
  await seedReflection({ date: "2024-02-20", fruits: ["JOY"], journalText: "Listening with joy" });
  await seedReflection({ date: "2024-02-21", fruits: ["LOVE"], journalText: "A quiet morning" });
  const januaryId = await seedReflection({
    date: "2024-01-30", fruits: ["LOVE"], journalText: "Listening in January",
  });

  const timeline = "/reflections/timeline";
  await signIn(page, timeline);
  await page.getByLabel("Words or Scripture").fill("Listening");
  await page.getByRole("combobox", { name: "Fruit", exact: true }).selectOption("LOVE");
  await page.getByRole("button", { name: "Find moments" }).click();
  await expect(page.getByText(`${TIMELINE_PAGE_SIZE + 2} reflections found`)).toBeVisible();
  await expect(page.getByRole("heading", { name: "February 2024" })).toBeVisible();
  await page.getByRole("link", { name: /Older reflections/ }).click();
  await expect(page.getByRole("heading", { name: "February 2024" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "January 2024" })).toBeVisible();
  await expect(page.locator(`a[href="/reflections/${januaryId}"]`)).toBeVisible();
  await page.getByRole("link", { name: /Newer reflections/ }).click();

  await page.getByLabel("Month", { exact: true }).fill("2024-02");
  await page.getByRole("button", { name: "Find moments" }).click();
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  await page.getByRole("link", { name: /Older reflections/ }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await expect(page.getByRole("heading", { name: "January 2024" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Listening reflection 1", exact: true })).toBeVisible();
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({
    q: "Listening", fruit: "LOVE", month: "2024-02", page: "2",
  });
  await page.getByRole("link", { name: /Newer reflections/ }).click();
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({
    q: "Listening", fruit: "LOVE", month: "2024-02",
  });

  await page.getByLabel("Words or Scripture").fill("no matching phrase");
  await page.getByRole("button", { name: "Find moments" }).click();
  await expect(page.getByText("No matching reflections surfaced yet.")).toBeVisible();
  await page.getByRole("link", { name: "Return to the full timeline" }).click();
  await expect(page).toHaveURL(timeline);
});
