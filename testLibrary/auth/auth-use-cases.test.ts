import { describe, expect, it, vi } from "vitest";
import { loginUser } from "@/lib/application/auth/login";
import { registerUser } from "@/lib/application/auth/register";
import { getCurrentUser } from "@/lib/application/auth/get-current-user";
import { authorizeUser } from "@/lib/application/auth/authorize-user";
import type { UserRecord } from "@/lib/ports/repositories/user-repository";

const user: UserRecord = {
  userid: "user-1",
  username: "alice",
  passwordHash: "hash",
  isAuthorized: false,
};

function createUsers() {
  return {
    findByUsername: vi.fn(async () => user),
    findById: vi.fn(async () => user),
    create: vi.fn(async () => user),
    authorize: vi.fn(async () => ({ ...user, isAuthorized: true })),
  };
}

describe("auth application use cases", () => {
  it("validates login and applies explicit authorization consent before creating the session", async () => {
    const users = createUsers();
    const setSession = vi.fn(async () => undefined);
    const result = await loginUser(
      { users, verifyPassword: vi.fn(async () => true), setSession },
      "alice",
      "password",
      true
    );

    expect(result?.isAuthorized).toBe(true);
    expect(users.authorize).toHaveBeenCalledWith(user.userid);
    expect(setSession).toHaveBeenCalledWith(user.userid);
  });

  it("does not create a session when credentials are invalid", async () => {
    const users = createUsers();
    const setSession = vi.fn(async () => undefined);
    const result = await loginUser(
      { users, verifyPassword: vi.fn(async () => false), setSession },
      "alice",
      "wrong",
      false
    );

    expect(result).toBeNull();
    expect(setSession).not.toHaveBeenCalled();
    expect(users.authorize).not.toHaveBeenCalled();
  });

  it("checks session readiness before creating a registered user", async () => {
    const users = createUsers();
    const assertSessionReady = vi.fn(() => undefined);
    const hashPassword = vi.fn(async () => "hashed-password");
    const setSession = vi.fn(async () => undefined);
    await registerUser({ users, assertSessionReady, hashPassword, setSession }, "alice", "password", false);

    expect(assertSessionReady).toHaveBeenCalledOnce();
    expect(users.create).toHaveBeenCalledWith("alice", "hashed-password", false);
    expect(setSession).toHaveBeenCalledWith(user.userid);
  });

  it("delegates current-user lookup and only writes authorization when needed", async () => {
    const users = createUsers();
    await expect(getCurrentUser(users, user.userid)).resolves.toEqual(user);
    await expect(authorizeUser(users, user.userid)).resolves.toEqual({ ...user, isAuthorized: true });
    expect(users.findById).toHaveBeenCalledWith(user.userid);
    expect(users.authorize).toHaveBeenCalledWith(user.userid);
  });
});
