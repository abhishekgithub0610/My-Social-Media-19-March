import { expect, test as base, type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { call, client, createBook, invitationPath, login, newBook, requireDevelopment, requireMutual,
  root, send, type Book, type Invitation, type PageResult } from "./support";

type Session = Awaited<ReturnType<typeof login>>;
let sessions: Promise<[Session, Session]> | undefined;
const test = base.extend<{
  actors: { a: APIRequestContext; b: APIRequestContext; owner: Session; recipient: Session };
}>({
  actors: async ({}, provide, info) => {
    sessions ??= (async () => [await login("A", info), await login("B", info)] as [Session, Session])();
    const [aUser, bUser] = await sessions;
    expect(aUser.id === bUser.id, "A and B must be distinct").toBe(false);
    const a = await client(aUser);
    const b = await client(bUser);
    try {
      await provide({ a, b, owner: aUser, recipient: bUser });
    } finally {
      await Promise.all([a.dispose(), b.dispose()]);
    }
  },
});

test("unauthenticated request requires a token", async ({}, info) => {
  requireDevelopment();
  const anonymous = await client();
  try { await call(anonymous, info, "GET", root + "/books", 401); }
  finally { await anonymous.dispose(); }
});

test("books: validation, owner scope, draft readiness and stale versions", async ({ actors: { a, b, recipient } }, info) => {
  const input = newBook("validation", "draft");
  await call(a, info, "POST", root + "/books", 400, { ...input, title: " " });
  await call(a, info, "POST", root + "/books", 400, { ...input, status: "ready", questions: [] });
  await call(a, info, "POST", root + "/books", 400, { ...input, questions: [input.questions[0], input.questions[0]] });
  const book = (await call<Book>(a, info, "POST", root + "/books", 201, input)).result;
  expect(book.status).toBe("draft");
  await call(a, info, "POST", root + "/invitations", 400, { bookId: book.id, recipientIds: [recipient.id] }, randomUUID());
  const aList = (await call<PageResult<Book>>(a, info, "GET", root + "/books?size=50", 200)).result;
  const bList = (await call<PageResult<Book>>(b, info, "GET", root + "/books?size=50", 200)).result;
  expect(aList.items.some(item => item.id === book.id)).toBe(true);
  expect(bList.items.some(item => item.id === book.id)).toBe(false);
  const update = { ...input, status: "ready", version: book.version };
  await call(b, info, "PUT", root + "/books/" + book.id, 404, update);
  const active = (await call<Book>(a, info, "PUT", root + "/books/" + book.id, 200, update)).result;
  expect(active.status).toBe("ready");
  expect(active.version === book.version).toBe(false);
  await call(a, info, "PUT", root + "/books/" + book.id, 409, update);
  await call(a, info, "GET", root + "/books?size=51", 400);
});

test("invitation lifecycle: eligibility, idempotency, private draft, snapshot and completed response", async ({ actors: { a, b, owner, recipient } }, info) => {
  const idA = owner.id;
  const idB = recipient.id;
  await requireMutual(a, recipient, info);
  const privacy = (await call<{ acceptInvitations: boolean; blocked: { id: string }[] }>(
    b, info, "GET", root + "/privacy", 200)).result;
  expect(privacy.acceptInvitations).toBe(true);
  expect(privacy.blocked.some(person => person.id === idA)).toBe(false);
  const input = newBook("lifecycle");
  const book = (await call<Book>(a, info, "POST", root + "/books", 201, input)).result;
  const payload = { bookId: book.id, recipientIds: [idB], message: "Synthetic invitation" };
  const key = randomUUID();
  await call(a, info, "POST", root + "/invitations", 400, payload);
  await call(a, info, "POST", root + "/invitations", 400, { ...payload, recipientIds: [idA] }, randomUUID());
  await call(a, info, "POST", root + "/invitations", 400, { ...payload, recipientIds: [idB, randomUUID()] }, randomUUID());
  const notificationIds = async () => {
    const { result } = await call<{ id: string; type: number | string; actor?: { id: string } }[]>(
      b, info, "GET", "/api/Notifications?pageSize=50", 200);
    return result.filter(item => item.actor?.id === idA &&
      (item.type === 7 || String(item.type).toLowerCase() === "slambookinvitation")).map(item => item.id);
  };
  const before = await notificationIds();
  const ids = (await call<string[]>(a, info, "POST", root + "/invitations", 201, payload, key)).result;
  expect(ids).toHaveLength(1);
  const after = await notificationIds();
  expect(after.filter(id => !before.includes(id))).toHaveLength(1);
  const path = invitationPath(ids[0]);
  const replay = (await call<string[]>(a, info, "POST", root + "/invitations", 200, payload, key)).result;
  expect(replay).toEqual(ids);
  expect((await notificationIds()).filter(id => !after.includes(id))).toHaveLength(0);
  await call(a, info, "POST", root + "/invitations", 409, { ...payload, message: "Changed" }, key);
  await call(a, info, "POST", root + "/invitations", 409, payload, randomUUID());

  const updated = (await call<Book>(a, info, "PUT", root + "/books/" + book.id, 200, {
    ...input, version: book.version, questions: [{ ...input.questions[0], prompt: "An edited question" }],
  })).result;
  expect(updated.questionVersion).toBeGreaterThan(book.questionVersion);
  const pending = (await call<Invitation>(b, info, "GET", path, 200)).result;
  expect(pending.questionVersion).toBe(book.questionVersion);
  expect(pending.questions?.[0]?.prompt).toBe(input.questions[0].prompt);
  const answers = { [input.questions[0].id]: "A synthetic response" };
  await call(b, info, "POST", path + "/submit", 400, { version: pending.version, answers: {} });
  await call(b, info, "PUT", path + "/draft", 400, { version: pending.version, answers: { [randomUUID()]: "wrong ID" } });
  await call(a, info, "PUT", path + "/draft", 404, { version: pending.version, answers });
  const draft = (await call<Invitation>(b, info, "PUT", path + "/draft", 200, { version: pending.version, answers })).result;
  expect(Boolean(draft.draftSavedAt)).toBe(true);
  await call(b, info, "PUT", path + "/draft", 409, { version: pending.version, answers });
  const readDraft = (await call<Invitation>(b, info, "GET", path, 200)).result;
  expect(readDraft.answers).toEqual(answers);
  const senderView = (await call<Invitation>(a, info, "GET", path, 200)).result;
  expect(senderView.answers == null && senderView.draftSavedAt == null).toBe(true);
  const submission = { version: draft.version, answers };
  const completed = (await call<Invitation>(b, info, "POST", path + "/submit", 200, submission)).result;
  expect(completed.status).toBe("completed");
  expect(Boolean(completed.submittedAt)).toBe(true);
  await call(b, info, "POST", path + "/submit", 200, submission);
  await call(b, info, "POST", path + "/submit", 409, {
    ...submission, answers: { [input.questions[0].id]: "Changed answer" },
  });
  expect(Date.parse(completed.responseEditUntil!) - Date.parse(completed.submittedAt!)).toBe(30 * 60 * 1000);
  expect((await call<Invitation>(b, info, "GET", path, 200)).result.responseReadAt).toBeNull();
  const revisedAnswers = { [input.questions[0].id]: "Revised answer" };
  await call(a, info, "PUT", path + "/response", 404, { version: completed.version, answers: revisedAnswers });
  const revised = (await call<Invitation>(b, info, "PUT", path + "/response", 200, {
    version: completed.version, answers: revisedAnswers,
  })).result;
  expect(revised.responseEditedAt).toBeTruthy();
  expect(revised.responseEditUntil).toBe(completed.responseEditUntil);
  expect(revised.responseReadAt).toBeNull();
  const read = (await call<Invitation>(a, info, "GET", path, 200)).result;
  expect(read.answers).toEqual(revisedAnswers);
  expect(read.responseReadAt).toBeTruthy();
  expect((await call<Invitation>(a, info, "GET", path, 200)).result.responseReadAt).toBe(read.responseReadAt);
  expect((await call<Invitation>(b, info, "GET", path, 200)).result.responseReadAt).toBe(read.responseReadAt);
  await call(b, info, "PUT", path + "/response", 409, { version: read.version, answers });
  for (const [actor, direction] of [[a, "sent"], [b, "received"]] as const) {
    const list = (await call<PageResult<Invitation>>(actor, info, "GET",
      root + "/invitations?status=completed&direction=" + direction + "&q=" + encodeURIComponent(input.title), 200)).result;
    expect(list.items.some(item => item.id === ids[0])).toBe(true);
  }
  await call(a, info, "GET", root + "/invitations?direction=invalid", 400);
  await call(a, info, "GET", root + "/invitations?status=invalid", 400);
  await call(a, info, "GET", invitationPath(randomUUID()), 404);
});

test("only the appropriate participant can cancel or decline", async ({ actors: { a, b, owner } }, info) => {
  await requireMutual(b, owner, info);
  for (const [action, allowed, forbidden, status] of [
    ["cancel", b, a, "cancelled"], ["decline", a, b, "declined"],
  ] as const) {
    const book = await createBook(b, info, action);
    const path = invitationPath(await send(b, info, book.id, owner.id));
    const detail = (await call<Invitation>(a, info, "GET", path, 200)).result;
    const body = { version: detail.version };
    await call(forbidden, info, "POST", path + "/" + action, 404, body);
    const closed = (await call<Invitation>(allowed, info, "POST", path + "/" + action, 200, body)).result;
    expect(closed.status).toBe(status);
    await call(allowed, info, "POST", path + "/" + action, 200, body);
    await call(a, info, "PUT", path + "/draft", 409, { version: closed.version, answers: {} });
    if (action === "decline") await call(b, info, "POST", root + "/invitations", 409,
      { bookId: book.id, recipientIds: [owner.id] }, randomUUID());
  }
});
