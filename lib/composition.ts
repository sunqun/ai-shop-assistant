import "server-only";
import { loginUser } from "@/lib/application/auth/login";
import { registerUser } from "@/lib/application/auth/register";
import { getCurrentUser } from "@/lib/application/auth/get-current-user";
import { authorizeUser } from "@/lib/application/auth/authorize-user";
import { assertSessionReady, setSession } from "@/lib/auth/auth-server";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { userRepository } from "@/lib/infrastructure/repositories/user-repository";

export const authUseCases = {
  login: (username: string, password: string, authorizationConsent: boolean) =>
    loginUser(
      { users: userRepository, verifyPassword, setSession },
      username,
      password,
      authorizationConsent
    ),
  register: (username: string, password: string, authorizationConsent: boolean) =>
    registerUser(
      { users: userRepository, hashPassword, assertSessionReady, setSession },
      username,
      password,
      authorizationConsent
    ),
  getCurrentUser: (userid: string) => getCurrentUser(userRepository, userid),
  authorizeUser: (userid: string) => authorizeUser(userRepository, userid),
};
