import "server-only";
import { loginUser } from "@/lib/application/auth/login";
import { registerUser } from "@/lib/application/auth/register";
import { getCurrentUser } from "@/lib/application/auth/get-current-user";
import { authorizeUser } from "@/lib/application/auth/authorize-user";
import { assertSessionReady, setSession } from "@/lib/auth/auth-server";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { userRepository } from "@/lib/infrastructure/repositories/user-repository";
import { createCommerceUseCases } from "@/lib/application/commerce/use-cases";
import { cartUseCases } from "@/lib/composition/cart";
import { quoteUseCases } from "@/lib/composition/quotes";
import { orderSubmissionUseCases } from "@/lib/composition/orders";
import { shoppingTaskPersistence } from "@/lib/composition/shopping-task-persistence";
export { shoppingTaskUseCases } from "@/lib/composition/shopping-task";
export { paymentLinkUseCases } from "@/lib/composition/payment-links";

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

export const commerceUseCases = createCommerceUseCases({
  reconcile: cartUseCases.reconcile,
  quote: quoteUseCases.quote,
  submitOrder: orderSubmissionUseCases.submitAiOrder,
  taskQuoteGuard: shoppingTaskPersistence,
});

export { assistantSearchUseCase } from "@/lib/composition/assistant-search";

export { assistantMessageUseCase } from "@/lib/composition/assistant-message";
