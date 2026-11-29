import { expect, request, test, type APIRequestContext, type TestInfo } from "@playwright/test";
import { randomUUID } from "node:crypto";

export const apiUrl = "http://localhost:7120";
export const apiTimeout = process.env.PWDEBUG === "1" ? 0 : 20_000;
type Actor = "A" | "B" | "C";
type Session = { id: string; accessToken: string; name: string; role: string };
export type Book = { id: string; title: string; version: string; questionVersion: number; status: string };
export type Invitation = {
  id: string;
  version: string;
  status: string;
  title: string;
  questionVersion: number;
  questions?: { id: string; prompt: string }[];
  answers?: Record<string, string | string[]>;
  draftSavedAt?: string;
  submittedAt?: string;
  responseEditUntil?: string | null;
  responseReadAt?: string | null;
  responseEditedAt?: string | null;
};
export type PageResult<T> = { items: T[]; hasMore: boolean };
const safeFields = new Set(["status", "isSuccess", "code", "questionCount", "questionVersion",
  "hasMore", "acceptInvitations", "type", "required"]);

function safeBody(value: unknown): unknown {
  if (Array.isArray(value)) return { count: value.length };
  if (value === null || typeof value !== "object") return undefined;
  return Object.fromEntries(Object.entries(value).flatMap(([key, entry]) => {
    if (safeFields.has(key) && (typeof entry === "number" || typeof entry === "boolean" ||
      typeof entry === "string" && /^[\w.-]{1,80}$/.test(entry))) return [[key, entry]];
    if (key === "errors" && Array.isArray(entry)) return [[key, entry.map(safeBody)]];
    if (["result", "items", "questions", "options", "recipientIds"].includes(key))
      return [[key, safeBody(entry)]];
    if (key === "answers" && entry && typeof entry === "object")
      return [[key, { count: Object.keys(entry).length }]];
    return [];
  }));
}

export function requireDevelopment() {
  if (process.env.SLAMBOOK_DEV_DB_CONFIRMED !== "1")
    throw new Error("Set SLAMBOOK_DEV_DB_CONFIRMED=1 after confirming the local API uses your development SQL Server.");
}

export async function login(actor: Actor, info: TestInfo): Promise<Session> {
  requireDevelopment();
  const email = process.env["SLAMBOOK_" + actor + "_EMAIL"];
  const password = process.env["SLAMBOOK_" + actor + "_PASSWORD"];
  if (!email || !password) throw new Error("Missing environment credentials for Slambook account " + actor + ".");
  // A standalone fetch keeps login bodies and tokens outside Playwright traces and attachments.
  const started = Date.now();
  const response = await fetch(apiUrl + "/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    redirect: "error",
    ...(apiTimeout ? { signal: AbortSignal.timeout(apiTimeout) } : {}),
  });
  await info.attach("Sign-in " + actor, {
    body: JSON.stringify({ method: "POST", endpoint: "/api/auth/login", status: response.status, durationMs: Date.now() - started }),
    contentType: "application/json",
  });
  expect(response.status, "Sign-in status for account " + actor).toBe(200);
  const data = (await response.json()).result as Session;
  expect(Boolean(data?.id && data?.accessToken), "Sign-in response contains user ID and access token").toBe(true);
  return data;
}

export async function client(session?: Session) {
  return request.newContext({
    baseURL: apiUrl,
    timeout: apiTimeout,
    ...(session ? { extraHTTPHeaders: { Authorization: "Bearer " + session.accessToken } } : {}),
  });
}

export async function call<T>(
  context: APIRequestContext, info: TestInfo, method: string, path: string,
  expected: number | number[], body?: unknown, key?: string,
): Promise<{ status: number; result: T }> {
  return test.step(method + " " + path.split("?")[0], async () => {
    const started = Date.now();
    let response;
    try {
      response = await context.fetch(path, {
        method, data: body, ...(key ? { headers: { "Idempotency-Key": key } } : {}),
        maxRedirects: 0, maxRetries: 0,
      });
    } catch {
      await info.attach("API transport failure", {
        body: JSON.stringify({ method, endpoint: path.split("?")[0], durationMs: Date.now() - started }),
        contentType: "application/json",
      });
      throw new Error("API transport failed for " + method + " " + path.split("?")[0]);
    }
    const status = response.status();
    const payload = await response.json().catch(() => undefined);
    await response.dispose();
    await info.attach("API " + method + " " + path.split("?")[0], {
      body: JSON.stringify({ method, endpoint: path.split("?")[0], status, expected,
        request: safeBody(body), response: safeBody(payload), durationMs: Date.now() - started }, null, 2),
      contentType: "application/json",
    });
    expect([expected].flat(), "Expected HTTP status; actual HTTP " + status).toContain(status);
    return { status, result: payload?.result as T };
  });
}

export const root = "/api/slambook";
export const invitationPath = (id: string) => root + "/invitations/" + id;
export const newBook = (label: string, status = "ready") => ({
  title: "PW Slambook " + label + " " + randomUUID().slice(0, 8),
  description: "Synthetic Playwright data",
  status,
  questions: [{ id: randomUUID(), prompt: "What is your favourite memory?", type: "long", required: true, options: [] as string[] }],
});
export async function createBook(context: APIRequestContext, info: TestInfo, label: string) {
  return (await call<Book>(context, info, "POST", root + "/books", 201, newBook(label))).result;
}
export async function send(context: APIRequestContext, info: TestInfo, bookId: string, recipientId: string) {
  return (await call<string[]>(context, info, "POST", root + "/invitations", 201,
    { bookId, recipientIds: [recipientId] }, randomUUID())).result[0];
}
export async function requireMutual(a: APIRequestContext, b: Session, info: TestInfo) {
  const list = (await call<PageResult<{ id: string }>>(a, info, "GET",
    root + "/eligible-recipients?size=50&q=" + encodeURIComponent(b.name ?? ""), 200)).result;
  expect(list.items.some(person => person.id === b.id),
    "B must already be eligible. Verify mutual follows, blocks and opt-out.").toBe(true);
}
