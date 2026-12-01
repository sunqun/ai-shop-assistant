import "server-only";
export { flashSaleUseCases } from "@/lib/composition/flash-sale";
import { randomUUID } from "node:crypto";
import { authorize, verifyAuthorizeTarget, type AuthorizeInput } from "@/lib/application/oauth/authorize";
import { issueEnrollmentCode, enrollClient, type EnrollClientInput } from "@/lib/application/oauth/enroll";
import { exchangeToken, type TokenRequest } from "@/lib/application/oauth/token";
import { revokeUserAuthorization, revokeInstanceAuthorization, disableClient } from "@/lib/application/oauth/revoke";
import { oauthRepository } from "@/lib/infrastructure/repositories/oauth-repository";
import { transactions } from "@/lib/infrastructure/transaction";
import { tokenHash, verifyClientSecret, verifyCodeChallenge, randomToken } from "@/lib/auth/oauth-crypto";
import { isOAuthAdmin } from "@/lib/auth/oauth-admin";
import { loginUser } from "@/lib/application/auth/login";
import { registerUser } from "@/lib/application/auth/register";
import { getCurrentUser } from "@/lib/application/auth/get-current-user";
import { authorizeUser } from "@/lib/application/auth/authorize-user";
import { setSession } from "@/lib/auth/auth-server";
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
      { users: userRepository, hashPassword, setSession },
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

const oauthDeps = {
  oauth: oauthRepository,
  transactions,
  now: () => new Date(),
  crypto: {
    tokenHash,
    verifyClientSecret,
    verifyCodeChallenge,
    randomToken,
    randomId: randomUUID,
  },
};

export const oauthUseCases = {
  issueEnrollmentCode: (userid: string) => issueEnrollmentCode({ ...oauthDeps, isAdmin: isOAuthAdmin }, userid),
  enrollClient: (input: EnrollClientInput) => enrollClient(oauthDeps, input),
  authorize: (input: AuthorizeInput) => authorize(oauthDeps, input),
  verifyAuthorizeTarget: (clientId: string, redirectUri: string) => verifyAuthorizeTarget(oauthDeps, clientId, redirectUri),
  exchangeToken: (input: TokenRequest) => exchangeToken(oauthDeps, input),
  revokeUserAuthorization: (userid: string, clientId: string) => revokeUserAuthorization(oauthDeps, userid, clientId),
  revokeInstanceAuthorization: (input: { clientId: string; clientSecret: string; token: string }) =>
    revokeInstanceAuthorization(oauthDeps, input),
  disableClient: (userid: string, clientId: string) => disableClient({ ...oauthDeps, isAdmin: isOAuthAdmin }, userid, clientId),
};
