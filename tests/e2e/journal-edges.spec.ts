import { expect, test } from "@playwright/test";
import { e2ePassword, e2eUsername, signIn } from "./fixtures";

test("keeps the journal private after a failed login and after logout", async ({ page }) => {
  await page.goto("/login");
  await page.locator('input[name="username"]').fill(e2eUsername);
  const password = page.locator('input[name="password"]');
  const openJournal = page.getByRole("button", { name: "Open journal" });
  await password.fill(`${e2ePassword}-incorrect`);
  await openJournal.click();
  await expect(page.getByText("Those details did not open this journal.")).toBeVisible();
  await page.goto("/");
  await expect(page).toHaveURL("/login?next=%2F");

  await page.locator('input[name="username"]').fill(e2eUsername);
  await password.fill(e2ePassword);
  await openJournal.click();
  await expect(page).toHaveURL("/");
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/login");
  await page.goto("/");
  await expect(page).toHaveURL("/login?next=%2F");
});

test("redirects unauthenticated reads and writes and leaves PWA assets public", async ({
  request,
  page,
}) => {
  const path = "/reflections/timeline?q=peace";
  for (const [method, status] of [["GET", 307], ["POST", 303]] as const) {
    const response = await request.fetch(path, { method, maxRedirects: 0 });
    expect(response.status()).toBe(status);
    const destination = new URL(response.headers().location, response.url());
    expect(destination.pathname).toBe("/login");
    expect(destination.searchParams.get("next")).toBe(path);
  }
  const manifest = await request.get("/manifest.webmanifest", { maxRedirects: 0 });
  expect(manifest.ok()).toBe(true);

  await signIn(page);
  await page.goto("/login");
  await expect(page).toHaveURL("/");
});

test("shows the journal's not-found UI for missing detail and delete routes", async ({
  page,
}) => {
  await signIn(page);
  for (const suffix of ["", "/delete"]) {
    await page.goto(`/reflections/missing-reflection${suffix}`);
    await expect(page.getByRole("heading", { name: "This entry may have moved." })).toBeVisible();
    await page.goto(`/testimonies/missing-draft${suffix}`);
    await expect(page.getByRole("heading", { name: "This draft may have been removed." })).toBeVisible();
  }
});
