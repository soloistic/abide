import { expect, it } from "vitest";
import { Fruit } from "../generated/prisma/enums";
import { FRUITS, FRUIT_LABELS, FRUIT_PROMPTS } from "./fruits";

it("matches the database enum in the canonical display order", () => {
  expect(FRUITS).toEqual([
    "LOVE", "JOY", "PEACE", "PATIENCE", "KINDNESS",
    "GOODNESS", "FAITHFULNESS", "GENTLENESS", "SELF_CONTROL",
  ]);
  expect(new Set(FRUITS)).toEqual(new Set(Object.values(Fruit)));
});

it("supplies a label and two distinct, nonblank prompts for every fruit", () => {
  for (const fruit of FRUITS) {
    expect(FRUIT_LABELS[fruit].trim(), fruit).not.toBe("");
    const prompts = FRUIT_PROMPTS[fruit].map((prompt) => prompt.trim());
    expect(prompts, fruit).toHaveLength(2);
    expect(prompts, fruit).not.toContain("");
    expect(new Set(prompts).size, fruit).toBe(2);
  }
});
