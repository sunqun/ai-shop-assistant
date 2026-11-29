export type ShoppingTaskAuthorization = {
  isAuthorized(userid: string): Promise<boolean>;
};
