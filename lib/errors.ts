export class AppError extends Error {
  constructor(public readonly code: string, message = code) { super(message); this.name = new.target.name; }
}
