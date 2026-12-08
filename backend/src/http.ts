import type { NextFunction, Request, Response } from "express";
import { z } from "zod";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const badRequest = (msg: string) => new HttpError(400, msg);
export const notFound = (what: string) => new HttpError(404, `${what} not found`);
export const forbidden = (msg = "You don't have access to this") => new HttpError(403, msg);

/** Parse a request body or query with zod; the first problem becomes a 400 with a readable message. */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.infer<S> {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  const issue = r.error.issues[0];
  const path = issue.path.join(".");
  throw badRequest(path ? `${path}: ${issue.message}` : issue.message);
}

/** Final error handler: known errors keep their status, everything else is a logged 500. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof SyntaxError && "body" in err) return res.status(400).json({ error: "Invalid JSON body" });
  if ((err as { type?: string }).type === "entity.too.large") return res.status(413).json({ error: "That file is too big" });
  if ((err as { code?: number }).code === 11000) return res.status(409).json({ error: "That value is already in use" });
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server" });
}

export const nowIso = () => new Date().toISOString();

/** YYYY-MM-DD in India time, matching the admin app's date picker. */
export const ymd = (d: Date | string) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
