import type { UserRepository } from "@/lib/ports/repositories/user-repository";

export function getCurrentUser(users: UserRepository, userid: string) {
  return users.findById(userid);
}
