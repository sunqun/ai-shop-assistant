export type UserRecord = {
  userid: string;
  username: string;
  passwordHash: string;
  isAuthorized: boolean;
};

export type UserRepository = {
  findByUsername(username: string): Promise<UserRecord | null>;
  findById(userid: string): Promise<UserRecord | null>;
  create(username: string, passwordHash: string, authorizationConsent: boolean): Promise<UserRecord>;
  authorize(userid: string): Promise<UserRecord | null>;
};
