import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { call, client, createBook, invitationPath, login, requireMutual, root,
  type Invitation, type PageResult } from "./support";

test("two simultaneous sends create one invitation; only one stale draft writer wins", async ({}, info) => {
  const owner = await login("A", info);
  const recipient = await login("B", info);
  const [a, b] = await Promise.all([client(owner), client(recipient)]);
  try {
    await requireMutual(a, recipient, info);
    const book = await createBook(a, info, "race");
    const send = () => call<string[]>(a, info, "POST", root + "/invitations", [201, 409],
      { bookId: book.id, recipientIds: [recipient.id] }, randomUUID());
    const sends = await Promise.all([send(), send()]);
    expect(sends.map(item => item.status).sort()).toEqual([201, 409]);
    const winner = sends.find(item => item.status === 201)!;
    const list = (await call<PageResult<Invitation>>(a, info, "GET",
      root + "/invitations?direction=sent&q=" + encodeURIComponent(book.title), 200)).result;
    expect(list.items.map(item => item.id)).toEqual(winner.result);
    const path = invitationPath(winner.result[0]);
    const invitation = (await call<Invitation>(b, info, "GET", path, 200)).result;
    const question = invitation.questions![0].id;
    const draft = (text: string) => call<Invitation>(b, info, "PUT", path + "/draft", [200, 409], {
      version: invitation.version, answers: { [question]: text },
    });
    const drafts = await Promise.all([draft("Synthetic draft A"), draft("Synthetic draft B")]);
    expect(drafts.map(item => item.status).sort()).toEqual([200, 409]);
    const saved = (await call<Invitation>(b, info, "GET", path, 200)).result;
    expect(saved.answers).toEqual(drafts.find(item => item.status === 200)?.result.answers);
  } finally {
    await Promise.all([a.dispose(), b.dispose()]);
  }
});
