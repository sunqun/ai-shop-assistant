import "server-only";
import { loginUser } from "@/lib/application/auth/login";
import { registerUser } from "@/lib/application/auth/register";
import { getCurrentUser } from "@/lib/application/auth/get-current-user";
import { authorizeUser } from "@/lib/application/auth/authorize-user";
import { assertSessionReady, setSession } from "@/lib/auth/auth-server";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { userRepository } from "@/lib/infrastructure/repositories/user-repository";
import { paymentLinkRepository } from "@/lib/infrastructure/repositories/payment-link-repository";
import { createPaymentLinkUseCases } from "@/lib/application/payment-links/use-cases";
import { createCommerceUseCases } from "@/lib/application/commerce/use-cases";
import { cartUseCases } from "@/lib/composition/cart";
import { quoteUseCases } from "@/lib/composition/quotes";
import { orderSubmissionUseCases } from "@/lib/composition/orders";
import { shoppingTaskQuoteGuard } from "@/lib/infrastructure/repositories/shopping-task-repository";
import { createAssistantSearchUseCase } from "@/lib/application/assistant/search-products";
import { assistantSearchDependencies } from "@/lib/infrastructure/assistant/search-products-agent";
import { createAssistantMessageUseCase } from "@/lib/application/assistant/handle-message";
import { assistantMessageAgentAdapter } from "@/lib/infrastructure/assistant/dialogue-message";
export { shoppingTaskUseCases } from "@/lib/composition/shopping-task";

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

export const paymentLinkUseCases = createPaymentLinkUseCases(paymentLinkRepository);

export const commerceUseCases = createCommerceUseCases({
  reconcile: cartUseCases.reconcile,
  quote: quoteUseCases.quote,
  submitOrder: orderSubmissionUseCases.submitAiOrder,
  taskQuoteGuard: shoppingTaskQuoteGuard,
});

export const assistantSearchUseCase = createAssistantSearchUseCase(assistantSearchDependencies);

export const assistantMessageUseCase = createAssistantMessageUseCase(assistantMessageAgentAdapter);
