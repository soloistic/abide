import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { Client } from "pg";
import { getDateKey } from "../../lib/dates";
import type { FruitValue } from "../../lib/fruits";

const databaseUrl =
  process.env.E2E_DATABASE_URL ||
  process.env.DATABASE_URL ||
  `postgresql://${process.env.USER || "postgres"}@localhost:5432/abide_e2e`;
const appTimeZone = process.env.APP_TIME_ZONE || "Europe/London";
export const e2eUsername = process.env.ABIDE_AUTH_USERNAME || "abide-e2e";
export const e2ePassword = process.env.ABIDE_AUTH_PASSWORD || "abide-e2e-password";

export function dateKey(date = new Date()) {
  return getDateKey(date, appTimeZone);
}

export async function withDatabase<T>(callback: (client: Client) => Promise<T>) {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    return await callback(client);
  } finally {
    await client.end();
  }
}

export async function signIn(page: Page, next = "/") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.locator('input[name="username"]').fill(e2eUsername);
  await page.locator('input[name="password"]').fill(e2ePassword);
  await page.getByRole("button", { name: "Open journal" }).click();
  await expect(page).toHaveURL(next);
}

export async function seedReflection({
  date = dateKey(),
  journalText = "I noticed love and peace in a hard conversation today.",
  fruits = ["LOVE", "PEACE"],
  scriptureRef = "Galatians 5:22-23",
  lessonLearned = "God is teaching me to listen before I answer.",
  prayerNote = null,
}: {
  date?: string;
  journalText?: string;
  fruits?: FruitValue[];
  scriptureRef?: string;
  lessonLearned?: string;
  prayerNote?: string | null;
} = {}) {
  const id = randomUUID();

  await withDatabase((client) =>
    client.query(
      `
        INSERT INTO "FruitReflection" (
          "id", "reflectionDate", "journalText", "fruits", "scriptureRef",
          "lessonLearned", "prayerNote", "createdAt", "updatedAt"
        )
        VALUES ($1, $2, $3, $4::"Fruit"[], $5, $6, $7, now(), now())
      `,
      [id, date, journalText, fruits, scriptureRef, lessonLearned, prayerNote],
    ),
  );

  return id;
}
