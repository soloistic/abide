import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE_CONFIRM_VALUE } from "../lib/delete-confirmation";
import { TESTIMONY_DELETE_CONFIRM_VALUE } from "../lib/testimony";
import {
  createTestimony,
  deleteReflection,
  deleteTestimony,
  updateReflection,
  updateTestimony,
} from "./actions";

const { prisma, redirect, revalidatePath } = vi.hoisted(() => ({
  prisma: {
    fruitReflection: { findMany: vi.fn(), update: vi.fn(), delete: vi.fn() },
    testimonyDraft: { create: vi.fn(), update: vi.fn(), delete: vi.fn() },
  },
  redirect: vi.fn((path: string): never => { throw new Error(path); }),
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ requireAuthenticatedUser: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/navigation", () => ({ redirect }));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("journal mutation failure paths", () => {
  it("rejects a testimony selection when a chosen reflection no longer exists", async () => {
    prisma.fruitReflection.findMany.mockResolvedValue([{ id: "still-here" }]);
    const form = new FormData();
    form.set("theme", "Listening");
    form.append("reflectionIds", "still-here");
    form.append("reflectionIds", "removed");

    await expect(createTestimony({}, form)).resolves.toEqual({
      message: "One of the chosen reflections could not be found.",
      values: { theme: "Listening", reflectionIds: ["still-here", "removed"] },
    });
    expect(prisma.testimonyDraft.create).not.toHaveBeenCalled();
  });

  it("reports a reflection removed before its edit was saved", async () => {
    const form = new FormData();
    form.set("journalText", "I took time to listen today.");
    form.set("lessonLearned", "Make room to listen.");
    form.set("fruits", "LOVE");
    prisma.fruitReflection.update.mockRejectedValueOnce({ code: "P2025" });

    await expect(updateReflection("removed", {}, form)).resolves.toEqual({
      message: "This reflection could not be found.",
    });
  });

  it("reports a draft removed before its edit was saved", async () => {
    const form = new FormData();
    form.set("title", "A season of listening");
    form.set("body", "I learned to listen patiently.");
    prisma.testimonyDraft.update.mockRejectedValueOnce({ code: "P2025" });

    await expect(updateTestimony("removed", {}, form)).resolves.toEqual({
      message: "This draft could not be found.",
    });
  });

  it.each([
    {
      name: "reflection",
      action: deleteReflection,
      remove: prisma.fruitReflection.delete,
      confirm: DELETE_CONFIRM_VALUE,
      confirmationPath: "/reflections/removed/delete",
      destination: "/",
    },
    {
      name: "testimony",
      action: deleteTestimony,
      remove: prisma.testimonyDraft.delete,
      confirm: TESTIMONY_DELETE_CONFIRM_VALUE,
      confirmationPath: "/testimonies/removed/delete",
      destination: "/testimonies",
    },
  ])("requires confirmation and tolerates an already deleted $name",
    async ({ action, remove, confirm, confirmationPath, destination }) => {
      const form = new FormData();
      await expect(action("removed", form)).rejects.toThrow(confirmationPath);
      expect(remove).not.toHaveBeenCalled();

      form.set("confirm", confirm);
      remove.mockRejectedValueOnce({ code: "P2025" });
      await expect(action("removed", form)).rejects.toThrow(destination);
      expect(remove).toHaveBeenCalledWith({ where: { id: "removed" } });
      expect(redirect).toHaveBeenLastCalledWith(destination);
    },
  );
});
