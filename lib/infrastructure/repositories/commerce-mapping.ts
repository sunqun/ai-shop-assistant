export function dateString(value: Date | string | null): string | null {
  return value instanceof Date ? value.toISOString() : value;
}

export function jsonValue<T>(value: string | T): T {
  return typeof value === "string" ? (JSON.parse(value) as T) : value;
}
