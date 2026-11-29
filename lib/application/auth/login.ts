import type { UserRepository, UserRecord } from "@/lib/ports/repositories/user-repository";

export type LoginDependencies = {
  users: UserRepository;
  verifyPassword: (password: string, storedHash: string) => Promise<boolean>;
  setSession: (userid: string) => Promise<void>;
};

export async function loginUser(
  dependencies: LoginDependencies,
  username: string,
  password: string,
  authorizationConsent: boolean
): Promise<UserRecord | null> {
  const user = await dependencies.users.findByUsername(username);
  if (!user || !(await dependencies.verifyPassword(password, user.passwordHash))) return null;

  const currentUser = authorizationConsent && !user.isAuthorized
    ? await dependencies.users.authorize(user.userid)
    : user;
  await dependencies.setSession(user.userid);
  return currentUser ?? user;
}
