import type { UserRepository, UserRecord } from "@/lib/ports/repositories/user-repository";

export async function authorizeUser(
  users: UserRepository,
  userid: string
): Promise<UserRecord | null> {
  const user = await users.findById(userid);
  if (!user || user.isAuthorized) return user;
  return (await users.authorize(userid)) ?? { ...user, isAuthorized: true };
}
