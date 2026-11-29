import type { UserRepository, UserRecord } from "@/lib/ports/repositories/user-repository";

export type RegisterDependencies = {
  users: UserRepository;
  hashPassword: (password: string) => Promise<string>;
  assertSessionReady: () => void;
  setSession: (userid: string) => Promise<void>;
};

export async function registerUser(
  dependencies: RegisterDependencies,
  username: string,
  password: string,
  authorizationConsent: boolean
): Promise<UserRecord> {
  dependencies.assertSessionReady();
  const user = await dependencies.users.create(
    username,
    await dependencies.hashPassword(password),
    authorizationConsent
  );
  await dependencies.setSession(user.userid);
  return user;
}
