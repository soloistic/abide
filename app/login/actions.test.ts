import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SESSION_COOKIE_NAME } from "../../lib/session";
import { login, logout } from "./actions";

const { cookieStore, cookies, redirect } = vi.hoisted(() => {
  const cookieStore = { set: vi.fn(), delete: vi.fn() };
  return {
    cookieStore,
    cookies: vi.fn(async () => cookieStore),
    redirect: vi.fn((path: string): never => { throw new Error(path); }),
  };
});

vi.mock("@/lib/auth", async () => import("../../lib/session"));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies }));
vi.mock("next/navigation", () => ({ redirect }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ABIDE_AUTH_USERNAME", "journal-owner");
  vi.stubEnv("ABIDE_AUTH_PASSWORD", "test-password");
  vi.stubEnv("ABIDE_SESSION_SECRET", "test-secret-with-enough-entropy");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function loginForm(next = "/") {
  const form = new FormData();
  form.set("username", "journal-owner");
  form.set("password", "test-password");
  form.set("next", next);
  return form;
}

it("reports missing auth configuration without writing a cookie", async () => {
  vi.stubEnv("ABIDE_SESSION_SECRET", undefined);
  const result = await login({}, loginForm());

  expect(result.message).toMatch(/^Authentication is not configured yet/);
  expect(cookies).not.toHaveBeenCalled();
});

it.each(["//example.com", "/login?next=/prayers"])(
  "sends a successful login with destination %s to the dashboard",
  async (next) => {
    await expect(login({}, loginForm(next))).rejects.toThrow("/");
    expect(cookieStore.set).toHaveBeenCalledWith(
      expect.objectContaining({ name: SESSION_COOKIE_NAME }),
    );
    expect(redirect).toHaveBeenCalledWith("/");
  },
);

it("deletes the session cookie on logout before redirecting to login", async () => {
  await expect(logout()).rejects.toThrow("/login");
  expect(cookieStore.delete).toHaveBeenCalledWith(SESSION_COOKIE_NAME);
  expect(redirect).toHaveBeenCalledWith("/login");
});
