export type IntentCatalogLookup = {
  findExactSubject(subject: string): Promise<string | null>;
};
