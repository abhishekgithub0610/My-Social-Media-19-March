import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { call, client, createBook, invitationPath, login, requireMutual, root, send,
  type Invitation, type PageResult } from "./support";

type Privacy = { acceptInvitations: boolean; blocked: { id: string }[] };

test("opt-out and a new test block enforce eligibility and close only a test invitation", async ({}, info) => {
  expect(process.env.SLAMBOOK_FRESH_PRIVACY_FIXTURE === "1",
    "Confirm a dedicated fixture pair with no B preference row and no existing pending invitations between them. See SLAMBOOK_PLAYWRIGHT.md.").toBe(true);
  const owner = await login("A", info);
  const recipient = await login("B", info);
  expect(owner.id === recipient.id, "A and B are distinct").toBe(false);
  const [a, b] = await Promise.all([client(owner), client(recipient)]);
  let createdPreference = false;
  let createdBlock = false;
  const blockPath = root + "/privacy/blocks/" + owner.id;
  const preferencePath = root + "/privacy";
  try {
    await requireMutual(a, recipient, info);
    const before = (await call<Privacy>(b, info, "GET", preferencePath, 200)).result;
    expect(before.acceptInvitations).toBe(true);
    expect(before.blocked.some(person => person.id === owner.id)).toBe(false);
    for (let page = 1; ; page++) {
      const pending = (await call<PageResult<Invitation & { sender: { id: string }; recipient: { id: string } }>>(
        b, info, "GET", root + "/invitations?status=pending&page=" + page + "&size=50", 200)).result;
      expect(pending.items.some(item => item.sender.id === owner.id || item.recipient.id === owner.id),
        "The fixture pair must have no pre-existing pending invitations.").toBe(false);
      if (!pending.hasMore) break;
    }
    const book = await createBook(a, info, "privacy");
    const rejected = () => call(a, info, "POST", root + "/invitations", 400,
      { bookId: book.id, recipientIds: [recipient.id] }, randomUUID());
    await call(b, info, "PUT", preferencePath, 200, { acceptInvitations: false });
    createdPreference = true;
    await rejected();
    await call(b, info, "PUT", preferencePath, 200, { acceptInvitations: true });
    const invitation = invitationPath(await send(a, info, book.id, recipient.id));
    await call(b, info, "PUT", blockPath, 200);
    createdBlock = true;
    const after = (await call<Privacy>(b, info, "GET", preferencePath, 200)).result;
    expect(after.blocked.some(person => person.id === owner.id)).toBe(true);
    await rejected();
    expect((await call<Invitation>(b, info, "GET", invitation, 200)).result.status).toBe("declined");
    await call(b, info, "DELETE", blockPath, 200);
    createdBlock = false;
    await requireMutual(a, recipient, info);
  } finally {
    try {
      if (createdBlock) await call(b, info, "DELETE", blockPath, 200);
      if (createdPreference) await call(b, info, "PUT", preferencePath, 200, { acceptInvitations: true });
    } finally {
      await Promise.all([a.dispose(), b.dispose()]);
    }
  }
});
