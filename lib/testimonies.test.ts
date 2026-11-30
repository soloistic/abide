import { expect, it, vi } from "vitest";
import { getTestimonySources } from "./testimonies";

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("./prisma", () => ({ prisma: { fruitReflection: { findMany } } }));

it("keeps the saved source order when a linked reflection is missing", async () => {
  findMany.mockResolvedValue([{ id: "first" }, { id: "last" }]);
  const ids = ["last", "missing", "first"];

  await expect(getTestimonySources(ids)).resolves.toEqual([
    { id: "last" }, { id: "first" },
  ]);
  expect(findMany).toHaveBeenCalledWith({ where: { id: { in: ids } } });
});
