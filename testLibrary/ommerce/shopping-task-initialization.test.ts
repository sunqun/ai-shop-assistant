// @vitest-environment node
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ session: vi.fn(), active: vi.fn(), toView: vi.fn((task: unknown) => task) }));
vi.mock("@/lib/auth/auth-server", () => ({ readSession: mocks.session }));
vi.mock("@/lib/composition", () => ({
  shoppingTaskUseCases: { getActive: mocks.active, toView: mocks.toView },
}));

import { GET } from "@/app/api/v1/assistant/tasks/route";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.session.mockResolvedValue({ userid: "new-user" });
});
afterEach(() => vi.restoreAllMocks());

describe("shopping task initialization", () => {
  it("returns an empty task for a user without task records", async () => {
    mocks.active.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ task: null });
  });

  it("keeps missing schema visible as an unavailable service instead of an empty task", async () => {
    const error = Object.assign(new Error("Table 'shop.shopping_tasks' doesn't exist"), {
      code: "ER_NO_SUCH_TABLE",
    });
    mocks.active.mockRejectedValue(error);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      code: "SHOPPING_TASK_UNAVAILABLE",
      message: "购物任务暂时无法处理，请稍后重试查询当前任务。",
    });
    expect(log).toHaveBeenCalledWith("shopping task request failed", { type: "Error" });
  });

  it("does not query tasks before authentication", async () => {
    mocks.session.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(mocks.active).not.toHaveBeenCalled();
  });

  it("fresh-install shopping_tasks schema drops the removed mode column and orders after users", () => {
    const ddl = readFileSync(new URL("../../db/ddl.sql", import.meta.url), "utf8");
    const usersStart = ddl.indexOf("CREATE TABLE IF NOT EXISTS users");
    const tasksStart = ddl.indexOf("CREATE TABLE IF NOT EXISTS shopping_tasks");
    const categoriesStart = ddl.indexOf("CREATE TABLE IF NOT EXISTS categories");

    expect(tasksStart).toBeGreaterThan(usersStart);
    const tasksBlock = ddl.slice(tasksStart, categoriesStart);
    expect(tasksBlock).toContain("task_id CHAR(36) NOT NULL PRIMARY KEY");
    expect(tasksBlock).not.toContain("mode");
  });
});
