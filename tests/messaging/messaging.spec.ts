import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";
import { expect, test, type BrowserContext } from "@playwright/test";

const apiOrigin = "http://127.0.0.1:47381";
let tokens: Record<string, string>;

test.beforeAll(() => {
  tokens = JSON.parse(readFileSync("test-results/messaging-fixture/tokens.json", "utf8"));
});

function request(user: string | null, path: string, method = "GET", body?: object) {
  return fetch(`${apiOrigin}/api/messaging/${path}`, {
    method,
    headers: {
      ...(user ? { Authorization: `Bearer ${tokens[user]}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body && JSON.stringify(body),
  });
}

function send(user: string, person: string, text: string, requestId = randomUUID()) {
  return request(user, `conversations/${person}`, "POST", { text, requestId });
}

test("API persists a private bounded chat, deduplicates retries and synchronizes reads", async () => {
  const users = ["alice", "bob", "charlie"];
  const events = users.map(() => [] as string[]);
  const connections = users.map((user, index) => {
    const connection = new HubConnectionBuilder()
      .withUrl(`${apiOrigin}/hubs/messaging`, { accessTokenFactory: () => tokens[user] })
      .configureLogging(LogLevel.None)
      .build();
    connection.on("ConversationChanged", (person: string) => events[index].push(person));
    return connection;
  });

  try {
    expect((await request(null, "conversations")).status).toBe(401);
    expect((await fetch(`${apiOrigin}/hubs/messaging/negotiate`, { method: "POST" })).status).toBe(401);
    await Promise.all(connections.map((connection) => connection.start()));
    expect((await send("alice", "alice", "Self")).status).toBe(404);
    expect((await send("alice", "blocked", "Blocked")).status).toBe(404);
    expect((await send("blocked", "alice", "Blocked")).status).toBe(404);
    expect((await request("alice", "conversations/blocked")).status).toBe(404);
    expect(await (await request("alice", "people?search=Blocked")).json()).toEqual([]);
    expect((await send("alice", "bob", "")).status).toBe(400);
    expect((await send("alice", "bob", "   ")).status).toBe(400);
    expect((await send("alice", "bob", "x".repeat(10_001))).status).toBe(400);
    expect((await request("alice", "conversations/bob", "POST",
      { text: "Attachment", requestId: randomUUID(), attachment: "photo" })).status).toBe(400);

    const firstId = randomUUID();
    const firstText = "x".repeat(9_907);
    const first = await Promise.all([
      send("alice", "bob", firstText, firstId),
      send("alice", "bob", firstText, firstId),
    ]);
    expect(first.map((response) => response.status)).toEqual([200, 200]);
    for (const response of first) expect((await response.json()).position).toBe(1);
    expect((await send("alice", "bob", "Changed content", firstId)).status).toBe(409);
    await expect.poll(() => events.map((userEvents) => userEvents.length)).toEqual([1, 1, 0]);

    const bobList = await (await request("bob", "conversations")).json();
    expect(await (await request("bob", "unread-count")).json()).toEqual({ count: 1 });
    expect(bobList.items).toHaveLength(1);
    expect(bobList.items[0]).toMatchObject({ person: { id: "alice" }, unreadCount: 1 });
    expect((await request("bob", "conversations/alice/read", "PATCH", { through: 1 })).status).toBe(204);
    await expect.poll(() => events.map((userEvents) => userEvents.length)).toEqual([2, 2, 0]);
    const aliceAfterRead = await (await request("alice", "conversations/bob")).json();
    expect(aliceAfterRead.messages[0]).toMatchObject({ position: 1, isRead: true, text: firstText });
    expect((await (await request("bob", "conversations")).json()).items[0].unreadCount).toBe(0);
    expect(await (await request("bob", "unread-count")).json()).toEqual({ count: 0 });

    for (let position = 2; position <= 9; position++) {
      expect((await send("bob", "alice", `Message ${position}`)).status).toBe(200);
    }
    expect((await request("alice", "conversations/bob/read", "PATCH", { positions: [9] })).status).toBe(204);
    const afterVisibleRead = await (await request("alice", "conversations/bob")).json();
    expect(afterVisibleRead.messages[8]).toMatchObject({ position: 9, isRead: true });
    expect(afterVisibleRead.messages[7]).toMatchObject({ position: 8, isRead: false });
    const final = await Promise.all([
      send("alice", "bob", "Alice's final message"),
      send("bob", "alice", "Bob's final message"),
    ]);
    expect(final.map((response) => response.status).sort()).toEqual([200, 409]);
    expect((await send("alice", "bob", "Eleventh")).status).toBe(409);
    expect((await send("bob", "alice", "Eleventh")).status).toBe(409);
    expect((await send("alice", "bob", firstText, firstId)).status).toBe(200);

    for (const [viewer, peer] of [["alice", "bob"], ["bob", "alice"]]) {
      const chat = await (await request(viewer, `conversations/${peer}`)).json();
      expect(chat.messages.map((message: { position: number }) => message.position)).toEqual(
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      );
      expect((await (await request(viewer, "conversations")).json()).items).toHaveLength(1);
    }
    expect((await (await request("charlie", "conversations")).json()).items).toEqual([]);
    expect((await (await request("charlie", "conversations/alice")).json()).messages).toEqual([]);
    await expect.poll(() => events.map((userEvents) => userEvents.length)).toEqual([12, 12, 0]);
  } finally {
    await Promise.allSettled(connections.map((connection) => connection.stop()));
  }
});

test("character usage allows more than ten messages and counts UTF-16 consistently", async () => {
  const sender = "page-13";
  const recipient = "page-14";
  const path = `conversations/${recipient}`;
  for (let index = 0; index < 12; index++) {
    expect((await send(sender, recipient, "😀")).status).toBe(200);
  }
  expect((await send(sender, recipient, "x".repeat(9_977))).status).toBe(409);
  expect((await send(sender, recipient, "x".repeat(9_976))).status).toBe(200);
  const chat = await (await request(sender, path)).json();
  expect(chat.messages).toHaveLength(13);
  expect((await send(sender, recipient, "x")).status).toBe(409);
  expect((await send(recipient, "page-15", "x".repeat(10_000))).status).toBe(200);
});

test("API paginates conversations and limits per-user discovery requests", async () => {
  for (let index = 0; index < 21; index++) {
    const user = `page-${String(index).padStart(2, "0")}`;
    expect((await send(user, "charlie", `Pagination ${index}`)).status).toBe(200);
  }
  const first = await (await request("charlie", "conversations")).json();
  const second = await (await request("charlie", `conversations?page=${first.nextPage}`)).json();
  expect(first.items).toHaveLength(20);
  expect(second.items).toHaveLength(1);
  expect(second.nextPage).toBeNull();
  expect(await (await request("charlie", "unread-count")).json()).toEqual({ count: 21 });
  expect((await request("charlie", "conversations/page-20/read", "PATCH", { positions: [1] })).status).toBe(204);
  const unread = await (await request("charlie", "conversations?unreadOnly=true")).json();
  expect(unread.items).toHaveLength(20);
  expect(unread.nextPage).toBeNull();
  expect(await (await request("charlie", "conversations?unreadOnly=true&search=Page%20Fixture%2020")).json())
    .toEqual({ items: [], nextPage: null });
  expect(first.items.map((item: { person: { id: string } }) => item.person.id)).not.toContain(second.items[0].person.id);

  let lastResponse: Response | undefined;
  for (let index = 0; index < 61; index++) {
    lastResponse = await request("charlie", "people?search=Page");
  }
  expect(lastResponse?.status).toBe(429);
  expect((await request("bob", "people?search=Page")).status).toBe(200);
});

test("profile messaging availability and per-user mute preserve unread chat status", async () => {
  const sender = "page-00";
  const recipient = "page-01";
  const chatPath = `conversations/${sender}`;
  expect(await (await request("alice", "people/blocked/availability")).json()).toEqual({ available: false });
  expect(await (await request(sender, `people/${sender}/availability`)).json()).toEqual({ available: false });
  expect(await (await request(sender, `people/${recipient}/availability`)).json()).toEqual({ available: true });
  expect((await request("alice", "conversations/blocked/mute", "PUT", { muted: true })).status).toBe(404);
  expect((await request(recipient, `${chatPath}/mute`, "PUT", { muted: true })).status).toBe(204);
  expect((await send(sender, recipient, "Muted but still unread")).status).toBe(200);

  const unread = await (await request(recipient, "conversations?unreadOnly=true")).json();
  expect(unread.items).toHaveLength(1);
  expect(unread.items[0]).toMatchObject({ person: { id: sender }, unreadCount: 1, isMuted: true });
  expect(await (await request(recipient, "unread-count")).json()).toEqual({ count: 0 });
  expect(await (await request(recipient, chatPath)).json()).toMatchObject({ isMuted: true });
  expect(await (await request(sender, `conversations/${recipient}`)).json()).toMatchObject({ isMuted: false });

  expect((await request(recipient, `${chatPath}/mute`, "PUT", { muted: false })).status).toBe(204);
  expect(await (await request(recipient, "unread-count")).json()).toEqual({ count: 1 });
  expect(await (await request(recipient, chatPath)).json()).toMatchObject({ isMuted: false });
});

test("deletion frees one slot, reports preserve evidence, and blocking stops both directions", async () => {
  const sender = "page-02";
  const recipient = "page-03";
  const fromSender = `conversations/${recipient}`;
  const fromRecipient = `conversations/${sender}`;
  const firstId = randomUUID();
  expect((await send(sender, recipient, "Reported message", firstId)).status).toBe(200);
  for (let position = 2; position <= 10; position++) {
    const length = position === 10 ? 1_104 : 1_110;
    expect((await send(sender, recipient, `Message ${position}`.padEnd(length, "x"))).status).toBe(200);
  }

  expect((await request(sender, `${fromSender}/messages/1/report`, "POST", { reason: 2 })).status).toBe(404);
  expect((await request(recipient, `${fromRecipient}/messages/1/report`, "POST", {
    reason: 2, description: "Report context",
  })).status).toBe(204);
  expect((await request(recipient, "reports")).status).toBe(403);
  expect((await request(sender, `${fromSender}/messages/1`, "DELETE")).status).toBe(204);
  expect((await send(sender, recipient, "Reported message", firstId)).status).toBe(409);

  const replacementId = randomUUID();
  const replacements = await Promise.all([send(sender, recipient, "Next from sender", replacementId), send(recipient, sender, "Next from recipient")]);
  expect(replacements.map((response) => response.status)).toEqual([200, 409]);
  expect(await replacements[0].json()).toMatchObject({ isWaiting: true, isRead: false });
  const retry = await send(sender, recipient, "Next from sender", replacementId);
  expect(retry.status).toBe(200);
  expect(await retry.json()).toMatchObject({ position: 11, isWaiting: true });
  const waitingChat = await (await request(recipient, fromRecipient)).json();
  expect(waitingChat.waitingCount).toBe(1);
  expect(waitingChat.messages.map((message: { position: number }) => message.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const waitingInbox = await (await request(recipient, "conversations?unreadOnly=true")).json();
  expect(waitingInbox.items[0]).toMatchObject({ unreadCount: 10, waitingCount: 1, latest: { position: 11, text: "" } });
  expect((await request(recipient, `${fromRecipient}/read`, "PATCH", { through: 10 })).status).toBe(204);
  expect((await (await request(recipient, "conversations?unreadOnly=true")).json()).items).toEqual([]);
  const allChats = await (await request(recipient, "conversations")).json();
  expect(allChats.items[0]).toMatchObject({ unreadCount: 0, waitingCount: 1 });
  const waitingOnly = await (await request(recipient, "conversations?waitingOnly=true")).json();
  expect(waitingOnly.items).toEqual([expect.objectContaining({ unreadCount: 0, waitingCount: 1 })]);
  expect((await request(recipient, `${fromRecipient}/messages/11/report`, "POST", { reason: 2 })).status).toBe(404);
  expect((await request(recipient, `${fromRecipient}/read`, "PATCH", { positions: [11] })).status).toBe(204);
  expect((await request(sender, `${fromSender}/messages/2`, "DELETE")).status).toBe(204);
  expect((await send(sender, recipient, "Second waiting message")).status).toBe(200);
  const removePath = `${fromRecipient}/messages/remove`;
  expect((await request(recipient, removePath, "POST", { positions: [1, 1] })).status).toBe(400);
  expect((await request(recipient, removePath, "POST", { positions: [1, 11] })).status).toBe(404);
  const beforePromotion = await (await request(recipient, fromRecipient)).json();
  expect(beforePromotion.waitingCount).toBe(2);
  expect(beforePromotion.messages[0].position).toBe(1);
  expect((await request(recipient, removePath, "POST", { positions: [1, 2] })).status).toBe(204);
  for (const [viewer, path] of [[sender, fromSender], [recipient, fromRecipient]]) {
    const chat = await (await request(viewer, path)).json();
    expect(chat.waitingCount).toBe(0);
    expect(chat.messages.map((message: { position: number }) => message.position))
      .toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(chat.messages.slice(-2)).toEqual([
      expect.objectContaining({ position: 11, isWaiting: false, isRead: false, text: "Next from sender" }),
      expect.objectContaining({ position: 12, isWaiting: false, isRead: false, text: "Second waiting message" }),
    ]);
  }
  const reports = await (await request("chat-admin", "reports")).json();
  expect(reports).toEqual([expect.objectContaining({ reporterId: recipient, senderId: sender,
    position: 1, text: "Reported message", reason: 2, description: "Report context" })]);
  const reportPath = `reports/${reports[0].id}/resolve`;
  expect((await request(recipient, reportPath, "PUT")).status).toBe(403);
  expect((await request("chat-admin", reportPath, "PUT", { note: "Reviewed the original message" })).status).toBe(204);
  expect((await request("chat-admin", reportPath, "PUT")).status).toBe(204);
  expect(await (await request("chat-admin", "reports")).json()).toEqual([]);
  const history = await (await request("chat-admin", "reports?resolved=true")).json();
  expect(history[0]).toMatchObject({ id: reports[0].id, resolvedById: "chat-admin",
    resolvedByName: "Chat Admin", resolvedAt: expect.any(String), resolutionNote: "Reviewed the original message" });

  expect((await request(sender, `${fromSender}/messages/3`, "DELETE")).status).toBe(204);
  const waitingBeforeDeletion = "Waiting before chat deletion".padEnd(1_110, "x");
  expect(await (await send(sender, recipient, waitingBeforeDeletion)).json()).toMatchObject({ isWaiting: true });
  const preview = await (await request(recipient, `${fromRecipient}/deletion-preview`)).json();
  expect(preview).toMatchObject({ messageCount: 10, waitingCount: 1, through: 13 });
  const undoable = await (await request(recipient, `${fromRecipient}/deletion`, "POST", { through: preview.through })).json();
  expect(undoable).toMatchObject({ status: 0, through: 13 });
  expect((await request(sender, `deletions/${undoable.id}`, "DELETE")).status).toBe(404);
  expect((await request(recipient, `deletions/${undoable.id}`, "DELETE")).status).toBe(204);
  expect(await (await request(recipient, fromRecipient)).json()).toMatchObject({ waitingCount: 1 });
  expect((await request("chat-admin", "fixture/fail-next-deletion", "POST")).status).toBe(204);
  const scheduled = await (await request(recipient, `${fromRecipient}/deletion`, "POST", { through: preview.through })).json();
  expect(await (await send(sender, recipient, "Arrived during Undo")).json()).toMatchObject({ position: 14, isWaiting: true });
  const deletionStatus = async () => ((await (await request(recipient, "deletions")).json()) as { id: string; status: number }[])
    .find((entry) => entry.id === scheduled.id)?.status;
  await expect.poll(deletionStatus, { timeout: 20_000 }).toBe(3);
  expect(await (await request(recipient, fromRecipient)).json()).toMatchObject({ waitingCount: 2 });
  expect((await request(sender, `deletions/${scheduled.id}/retry`, "POST")).status).toBe(404);
  expect((await request(recipient, `deletions/${scheduled.id}/retry`, "POST")).status).toBe(204);
  const cutoffPath = `${fromRecipient}?through=${preview.through}`;
  await expect.poll(deletionStatus, { timeout: 20_000 }).toBe(1);
  expect((await request(recipient, `deletions/${scheduled.id}`, "DELETE")).status).toBe(404);
  const afterDeletion = await (await request(recipient, fromRecipient)).json();
  expect(afterDeletion.waitingCount).toBe(0);
  expect(afterDeletion.messages).toEqual([expect.objectContaining({ position: 14, text: "Arrived during Undo" })]);
  const remainingPeerHistory = await (await request(sender, fromSender)).json();
  expect(remainingPeerHistory.messages.at(-2)).toMatchObject({ text: waitingBeforeDeletion, isWaiting: false });
  expect(remainingPeerHistory.messages).toHaveLength(11);
  expect((await request(recipient, cutoffPath, "DELETE")).status).toBe(204);
  expect(await (await request(recipient, fromRecipient)).json()).toMatchObject({ messages: afterDeletion.messages });
  expect((await send(recipient, sender, "New conversation activity")).status).toBe(200);

  expect((await request(recipient, `${fromRecipient}/block`, "PUT")).status).toBe(204);
  expect((await send(sender, recipient, "Blocked")).status).toBe(404);
  expect((await send(recipient, sender, "Blocked")).status).toBe(404);
  expect((await request(sender, fromSender)).status).toBe(404);
});

test("messaging privacy allows followed senders and preserves existing conversations", async () => {
  const recipient = "page-06";
  expect((await send("page-08", recipient, "An existing chat")).status).toBe(200);
  expect((await request(recipient, "privacy", "PUT", { followingOnly: true })).status).toBe(204);
  expect(await (await request(recipient, "privacy")).json()).toMatchObject({ followingOnly: true, blocked: [] });
  expect(await (await request("page-09", `people/${recipient}/availability`)).json()).toEqual({ available: false });
  expect((await send("page-09", recipient, "New chat without a follow")).status).toBe(404);
  expect((await send("page-07", recipient, "The recipient follows me")).status).toBe(200);
  expect((await send("page-08", recipient, "Existing chats still work")).status).toBe(200);
  expect((await request(recipient, "conversations/page-07/block", "PUT")).status).toBe(204);
  expect((await send("page-07", recipient, "Blocks take precedence")).status).toBe(404);
  expect((await (await request(recipient, "privacy")).json()).blocked).toMatchObject([{ id: "page-07" }]);
  expect((await request(recipient, "conversations/page-07/block", "DELETE")).status).toBe(204);
  expect((await send("page-07", recipient, "Allowed again")).status).toBe(200);
});

async function connectBrowser(context: BrowserContext, user: string, webOrigin: string) {
  const liveSockets = new Set<WebSocket>();
  let conversationChanges = 0;
  let paused = false;
  let loseFirstSendResponse = user === "browser-alice";

  await context.addInitScript(({ id, accessToken }) => {
    localStorage.setItem("auth-storage", JSON.stringify({
      version: 0,
      state: { user: { id, email: `${id}@messaging.test`, role: id === "chat-admin" ? "Admin" : "User", name: id }, accessToken },
    }));
  }, { id: user, accessToken: tokens[user] });
  await context.route((url) => url.origin !== webOrigin, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/buddies/browser-bob") {
      await route.fulfill({
        json: { isSuccess: true, result: {
          id: "browser-bob", displayName: "Bob Browser", buddyName: "Bob", aboutBuddy: "",
          isFollowing: false, isOwner: false,
        } },
        headers: { "access-control-allow-origin": webOrigin, "access-control-allow-credentials": "true" },
      });
      return;
    }
    if (!url.pathname.startsWith("/api/messaging/") && !url.pathname.startsWith("/hubs/messaging") &&
        !url.pathname.startsWith("/api/users/blocked")) {
      await route.abort();
      return;
    }
    if (paused && url.pathname.startsWith("/hubs/messaging")) {
      await route.abort();
      return;
    }
    // Exercise compatibility with an API instance that does not apply the unread filter.
    if (user === "browser-bob" && url.pathname === "/api/messaging/conversations") {
      url.searchParams.delete("unreadOnly");
    }
    const response = await route.fetch({ url: apiOrigin + url.pathname + url.search });
    if (loseFirstSendResponse && url.pathname === "/api/messaging/conversations/browser-bob" &&
      route.request().method() === "POST" && response.ok()) {
      loseFirstSendResponse = false;
      await route.fulfill({ status: 503, json: { message: "Test connection failure" },
        headers: { "access-control-allow-origin": webOrigin, "access-control-allow-credentials": "true" } });
      return;
    }
    if (url.pathname.startsWith("/api/messaging/conversations/") && route.request().method() === "GET") {
      // Keep the history request in flight while SignalR and the mutation both refresh it.
      await delay(500);
    }
    await route.fulfill({
      response, headers: {
        ...response.headers(), "access-control-allow-origin": webOrigin, "access-control-allow-credentials": "true",
      },
    });
  });

  await context.routeWebSocket("**/hubs/messaging?*", (client) => {
    if (paused) {
      client.close({ code: 4001 });
      return;
    }
    const url = new URL(client.url());
    const socket = new WebSocket(`ws://127.0.0.1:47381${url.pathname}${url.search}`);
    const pending: (string | Buffer)[] = [];
    liveSockets.add(socket);
    socket.addEventListener("open", () => {
      for (const message of pending) socket.send(typeof message === "string" ? message : new Uint8Array(message));
    });
    socket.addEventListener("message", ({ data }) => {
      if (typeof data === "string" && data.includes('"target":"ConversationChanged"')) conversationChanges++;
      client.send(data);
    });
    socket.addEventListener("close", () => {
      liveSockets.delete(socket);
      client.close();
    });
    client.onMessage((message) => {
      if (socket.readyState === WebSocket.CONNECTING) pending.push(message);
      if (socket.readyState === WebSocket.OPEN) socket.send(typeof message === "string" ? message : new Uint8Array(message));
    });
    client.onClose(() => socket.close());
  });
  return {
    disconnect() {
      paused = true;
      for (const socket of liveSockets) socket.close(4001);
    },
    reconnect() { paused = false; },
    get conversationChanges() { return conversationChanges; },
    get connected() { return [...liveSockets].some((socket) => socket.readyState === WebSocket.OPEN); },
  };
}

test("browser users receive live messages and unread updates, recover after reconnect, and use the mobile layout", async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const webOrigin = new URL(baseURL!).origin;
    const aliceConnection = await connectBrowser(desktop, "browser-alice", webOrigin);
    const bobConnection = await connectBrowser(mobile, "browser-bob", webOrigin);
    const alice = await desktop.newPage();
    const bob = await mobile.newPage();
    const failedHistoryLoads: string[] = [];
    for (const page of [alice, bob]) {
      page.on("requestfailed", (request) => {
        if (request.method() === "GET" && new URL(request.url()).pathname.startsWith("/api/messaging/conversations/")) {
          failedHistoryLoads.push(request.failure()?.errorText ?? "Unknown request failure");
        }
      });
    }
    await Promise.all([alice.goto(`${webOrigin}/buddies/browser-bob`), bob.goto(`${webOrigin}/messages`)]);
    await expect.poll(() => aliceConnection.connected && bobConnection.connected).toBe(true);
    await expect(bob.getByText(/Connecting to live updates|Live updates disconnected/)).toHaveCount(0);
    await alice.getByRole("link", { name: "Message", exact: true }).click();
    await expect(alice).toHaveURL(/\/messages\?person=browser-bob$/);

    const composer = alice.getByRole("textbox", { name: "Message" });
    await composer.fill("a".repeat(10_001));
    await expect(alice.getByText(/exceeds the 10,000-character chat limit/)).toBeVisible();
    await composer.fill("a".repeat(10_000));
    await expect(alice.getByRole("button", { name: "Send message" })).toBeEnabled();
    await expect(alice.getByText(/exceeds the 10,000-character chat limit/)).toHaveCount(0);
    await composer.fill("Hello from desktop");
    await alice.getByRole("button", { name: "New chat", exact: true }).click();
    await alice.getByRole("searchbox", { name: "Search people" }).fill("Bob Browser");
    await alice.getByRole("button", { name: "Bob Browser" }).click();
    await expect(composer).toHaveValue("Hello from desktop");
    await alice.reload();
    await expect(composer).toHaveValue("Hello from desktop");
    failedHistoryLoads.length = 0;
    await expect(alice.getByText("10,000 of 10,000 characters")).toHaveCount(0);
    await composer.press("Enter");
    const failedMessage = alice.getByRole("group", { name: "Message with a send error" });
    await expect(failedMessage.getByText("Hello from desktop", { exact: true })).toBeVisible();
    await failedMessage.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(failedMessage).toHaveCount(0);
    await expect(composer).toHaveValue("");
    await expect(alice.getByRole("log")).toContainText("Hello from desktop");
    await expect(alice.getByText("10,000 of 10,000 characters")).toHaveCount(0);
    await expect(alice.getByRole("log").locator("[data-message-position]").filter({ hasText: "Hello from desktop" })).toHaveCount(1);
    await expect(alice.getByRole("img", { name: "Read", exact: true })).toHaveCount(0);
    await expect(bob.getByLabel("1 unread messages")).toBeVisible();
    await bob.getByRole("button", { name: "Unread", exact: true }).click();
    const bobMessaging = bob.getByRole("button", { name: "Messaging", exact: true });
    await expect(bobMessaging).toHaveAccessibleDescription("1 unread conversation");
    await expect(bob.getByRole("button", { name: /^Alice Browser/ }).getByText("Alice Browser"))
      .toHaveCSS("color", "rgb(0, 0, 0)");
    await bob.getByRole("button", { name: "Messaging", exact: true }).click();
    const bobDrawer = bob.getByRole("dialog", { name: "Messaging" });
    await bobDrawer.getByRole("button", { name: "Unread", exact: true }).click();
    await bobDrawer.getByRole("searchbox", { name: "Search recent chats" }).fill("Alice");
    const unreadChat = bobDrawer.getByRole("link", { name: /Alice Browser/ });
    await expect(unreadChat).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await unreadChat.click();
    await expect(bobDrawer).toBeHidden();
    await expect(bob.getByRole("log")).toContainText("Hello from desktop", { timeout: 35_000 });
    await expect(bob.getByRole("log").getByText("New messages", { exact: true })).toBeVisible();
    await expect(alice.getByRole("img", { name: "Read", exact: true })).toBeVisible();
    await expect(bobMessaging).not.toHaveAttribute("aria-describedby");
    await expect(bob.getByRole("img", { name: "Read", exact: true })).toHaveCount(0);

    await bob.getByRole("button", { name: "Mute chat", exact: true }).click();
    await expect(bob.getByRole("button", { name: "Unmute chat", exact: true })).toBeVisible();
    const hideSecondMessage = await bob.addStyleTag({ content: '[data-message-position="2"] { display: none !important; }' });
    bobConnection.disconnect();
    await expect(bob.getByText(/Reconnecting|Live updates disconnected/)).toBeVisible();
    expect((await send("browser-alice", "browser-bob", "Sent while disconnected")).status).toBe(200);
    bobConnection.reconnect();
    await expect.poll(() => bobConnection.connected).toBe(true);
    await expect(bob.getByRole("log")).toContainText("Sent while disconnected");
    expect((await (await request("browser-alice", "conversations/browser-bob")).json()).messages[1].isRead)
      .toBe(false);
    await expect(bobMessaging).not.toHaveAttribute("aria-describedby");
    await bob.getByRole("button", { name: "Unmute chat", exact: true }).click();
    await expect(bobMessaging).toHaveAccessibleDescription("1 unread conversation");
    await hideSecondMessage.evaluate((element) => element.parentNode?.removeChild(element));
    await expect(alice.getByRole("img", { name: "Read", exact: true })).toHaveCount(2);

    const compactHistory = await bob.addStyleTag({ content: '[role="log"] { max-height: 80px; }' });
    const bobHistory = bob.getByRole("log");
    await bobHistory.evaluate((element) => {
      element.scrollTop = 0;
      element.dispatchEvent(new Event("scroll"));
    });
    expect((await send("browser-alice", "browser-bob", "Message while scrolled up")).status).toBe(200);
    const jumpButton = bob.getByRole("button", { name: "New messages" });
    await expect(jumpButton).toBeVisible();
    expect(await bobHistory.evaluate((element) => element.scrollTop)).toBe(0);
    expect((await (await request("browser-alice", "conversations/browser-bob")).json()).messages[2].isRead)
      .toBe(false);
    await jumpButton.click();
    await expect(jumpButton).toBeHidden();
    await expect(alice.getByRole("img", { name: "Read", exact: true })).toHaveCount(3);
    await compactHistory.evaluate((element) => element.parentNode?.removeChild(element));

    const tenthMessage = "The tenth message!!";
    const firstThree = ["Hello from desktop", "Sent while disconnected", "Message while scrolled up"];
    const fillerLength = 10_000 - tenthMessage.length - firstThree.reduce((sum, text) => sum + text.length, 0);
    for (let position = 4; position <= 9; position++) {
      const length = position === 9 ? fillerLength - 5_000 : 1_000;
      expect((await send("browser-alice", "browser-bob", `Browser message ${position}`.padEnd(length, "x"))).status).toBe(200);
    }
    expect((await request("browser-bob", "conversations/browser-alice/read", "PATCH", { through: 9 })).status).toBe(204);
    await expect(alice.getByRole("log").locator("[data-message-position]")).toHaveCount(9);
    await expect(alice.getByText("10,000 of 10,000 characters")).toHaveCount(0);
    const hideTenthMessage = await bob.addStyleTag({ content: '[data-message-position="10"] { display: none !important; }' });
    await composer.fill(tenthMessage);
    await composer.press("Enter");
    await expect(bob.getByRole("log").locator("[data-message-position]")).toHaveCount(10);
    await expect(alice.getByRole("log").getByText(tenthMessage, { exact: false })).toBeVisible();
    await expect(alice.getByRole("button", { name: "Choose a message to delete" })).toHaveCount(0);
    await composer.fill("x");
    await expect(alice.getByText("Shorten this message or free 1 more character to send it.")).toBeVisible();
    await expect(alice.getByRole("button", { name: "Send message" })).toBeDisabled();
    await alice.getByRole("button", { name: "Choose a message to delete" }).click();
    await expect(alice.getByRole("button", { name: "Delete message 1", exact: true })).toBeFocused();
    await expect(bob.getByRole("textbox", { name: "Message" })).toBeEnabled();
    await expect(bob.getByRole("button", { name: "Choose a message to delete" })).toHaveCount(0);
    await hideTenthMessage.evaluate((style) => style.parentNode?.removeChild(style));
    expect(failedHistoryLoads).toEqual([]);
    await bob.reload();
    await expect(bob.getByRole("log")).toContainText("The tenth message");
    await expect(bobMessaging).not.toHaveAttribute("aria-describedby");
    await bob.getByRole("button", { name: "Back to chats" }).click();
    await bob.getByRole("button", { name: "Unread", exact: true }).click();
    await expect(bob.getByText("No unread chats match this view.")).toBeVisible();
    await bobMessaging.click();
    await bobDrawer.getByRole("button", { name: "Unread", exact: true }).click();
    await expect(bobDrawer.getByText("No unread chats match this view.")).toBeVisible();
    await bobDrawer.getByRole("button", { name: "Close messaging" }).click();
    await bob.getByRole("button", { name: "All", exact: true }).click();
    await bob.getByRole("button", { name: /^Alice Browser/ }).click();
    await bob.getByRole("button", { name: "Chat options" }).click();
    await bob.getByRole("button", { name: "Report message", exact: true }).click();
    const report = bob.getByRole("dialog", { name: "Report message" });
    await report.getByLabel("Message", { exact: true }).selectOption("10");
    await report.getByRole("button", { name: "Submit report" }).click();
    await expect(bob.getByText("Message reported.")).toBeVisible();

    await alice.getByRole("button", { name: "Delete message 10", exact: true }).click();
    await alice.getByRole("dialog", { name: "Delete message" }).getByRole("button", { name: "Delete for me" }).click();
    await expect(alice.getByRole("log")).not.toContainText(tenthMessage);
    await expect(alice.getByText("10,000 of 10,000 characters")).toHaveCount(0);
    await expect(composer).toBeEnabled();
    await expect(bob.getByRole("log")).toContainText("The tenth message");
    await composer.fill("Waiting replacement");
    await expect(alice.getByRole("button", { name: "Send message" })).toBeEnabled();
    await composer.press("Enter");
    await expect(bob.getByText("1 new message is waiting. Delete older messages from your view to make space.")).toBeVisible();
    await expect(bob.getByRole("log")).not.toContainText("Waiting replacement");
    const waitingMessage = alice.getByRole("log").locator("[data-message-position]").filter({ hasText: "Waiting replacement" });
    await expect(waitingMessage.getByText("Waiting for space")).toBeVisible();
    await expect(waitingMessage.getByRole("img", { name: "Read" })).toHaveCount(0);
    await bobMessaging.click();
    await bobDrawer.getByRole("button", { name: "Waiting", exact: true }).click();
    const waitingChatRow = bobDrawer.getByRole("link", { name: /Alice Browser/ });
    await expect(waitingChatRow.getByLabel("1 waiting messages")).toHaveText("1 waiting");
    await expect(waitingChatRow.getByLabel("1 unread messages")).toHaveCount(0);
    await bobDrawer.getByRole("button", { name: "Close messaging" }).click();
    await bob.getByRole("button", { name: "Make room" }).click();
    const makeRoom = bob.getByRole("dialog", { name: "Make room" });
    await expect(makeRoom.getByRole("button", { name: "Remove selected messages" })).toBeDisabled();
    await makeRoom.getByRole("button", { name: "Select oldest" }).click();
    await expect(makeRoom.getByRole("checkbox", { name: /Hello from desktop/ })).toBeChecked();
    await expect(makeRoom.getByText("Remove 2 messages to reveal 1 of 1 waiting message.")).toBeVisible();
    await makeRoom.getByRole("checkbox", { name: /Sent while disconnected/ }).uncheck();
    await expect(makeRoom.getByText("Remove 1 message to reveal 0 of 1 waiting message.")).toBeVisible();
    await expect(makeRoom.getByText("Free 1 more character to reveal the next waiting message.")).toBeVisible();
    await makeRoom.getByRole("checkbox", { name: /The tenth message/ }).check();
    await expect(makeRoom.getByText("Remove 2 messages to reveal 1 of 1 waiting message.")).toBeVisible();
    await makeRoom.getByRole("button", { name: "Remove selected messages" }).click();
    await expect(bob.getByRole("log")).toContainText("Waiting replacement");
    await expect(bob.getByRole("log")).not.toContainText("The tenth message");
    await expect(bob.getByRole("log")).not.toContainText("Hello from desktop");
    await expect(waitingMessage.getByText("Waiting for space")).toHaveCount(0);
    const bobComposer = bob.getByRole("textbox", { name: "Message" });
    await bobComposer.fill("A replacement");
    await bobComposer.press("Enter");
    await expect(alice.getByText("1 new message is waiting. Delete older messages from your view to make space.")).toBeVisible();
    await alice.getByRole("button", { name: "Delete message 1", exact: true }).click();
    await alice.getByRole("dialog", { name: "Delete message" }).getByRole("button", { name: "Delete for me" }).click();
    await expect(alice.getByRole("log")).toContainText("A replacement");
    await expect(composer).toBeEnabled();

    await bob.getByRole("button", { name: "Chat options" }).click();
    await bob.getByRole("button", { name: "Block user", exact: true }).click();
    await bob.getByRole("dialog", { name: "Block user" }).getByRole("button", { name: "Block user" }).click();
    await expect(bob.getByText("User blocked.")).toBeVisible();
    await expect(alice.getByText("This conversation is unavailable.")).toBeVisible();
    await bob.getByRole("button", { name: "Messaging privacy", exact: true }).click();
    const inboxPrivacy = bob.getByRole("region", { name: "Messaging privacy" });
    await inboxPrivacy.getByLabel("Who can message me?").selectOption("following");
    await expect(inboxPrivacy.getByText("Messaging privacy saved.")).toBeVisible();
    await bob.getByRole("link", { name: "Manage blocked users", exact: true }).click();
    await expect(bob).toHaveURL(/\/settings\/blocked-users$/, { timeout: 60_000 });
    const blockedUsers = bob.getByRole("region", { name: "Manage blocked users" });
    await expect(blockedUsers.getByText("Alice Browser")).toBeVisible();
    await blockedUsers.getByRole("button", { name: "Unblock Alice Browser", exact: true }).click();
    await expect(blockedUsers.getByText("No blocked users.")).toBeVisible();
  } finally {
    await Promise.all([
      desktop.unrouteAll({ behavior: "ignoreErrors" }),
      mobile.unrouteAll({ behavior: "ignoreErrors" }),
    ]);
    await Promise.all([desktop.close(), mobile.close()]);
  }
});

test("browser deletes individual chats from the header, list and drawer", async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const secondDevice = await browser.newContext();
  try {
    for (const peer of ["page-17", "page-18", "page-19"]) {
      expect((await send(peer, "page-16", "Keep my copy")).status).toBe(200);
    }
    const webOrigin = new URL(baseURL!).origin;
    await connectBrowser(context, "page-16", webOrigin);
    const secondConnection = await connectBrowser(secondDevice, "page-16", webOrigin);
    const page = await context.newPage();
    const otherPage = await secondDevice.newPage();
    await otherPage.goto(`${webOrigin}/messages`);
    await expect.poll(() => secondConnection.connected).toBe(true);
    await page.goto(`${webOrigin}/messages?person=page-17`);
    const dialog = page.getByRole("dialog", { name: "Delete chat" });
    const draft = page.getByRole("textbox", { name: "Message" });
    await draft.fill("Keep this draft after undo");

    await page.getByRole("button", { name: "Chat options", exact: true }).click();
    await page.getByRole("button", { name: "Delete chat", exact: true }).click();
    await expect(dialog.getByText("Remove 1 message from your chat with Page Fixture 17?")).toBeVisible();
    await expect(dialog.getByText("Your unsent draft will also be cleared.")).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("log")).toContainText("Keep my copy");
    await page.getByRole("button", { name: "Chat options", exact: true }).click();
    await page.getByRole("button", { name: "Delete chat", exact: true }).click();
    await dialog.getByRole("button", { name: "Delete chat", exact: true }).click();
    await expect(page.getByRole("log")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Page Fixture 17/ })).toHaveCount(0);
    await otherPage.getByRole("button", { name: "Undo", exact: true }).click();
    await page.getByRole("button", { name: /^Page Fixture 17/ }).click();
    await expect(draft).toHaveValue("Keep this draft after undo");
    await page.getByRole("button", { name: "Chat options", exact: true }).click();
    await page.getByRole("button", { name: "Delete chat", exact: true }).click();
    await dialog.getByRole("button", { name: "Delete chat", exact: true }).click();
    const [confirmed] = await Promise.all([
      page.waitForResponse((response) => response.request().method() === "POST"
        && /\/api\/messaging\/deletions\/[^/]+\/confirm$/.test(new URL(response.url()).pathname)),
      page.getByRole("button", { name: "Delete now", exact: true }).click(),
    ]);
    expect(confirmed.status()).toBe(204);
    await expect.poll(async () => (await (await request("page-16", "conversations/page-17")).json()).messages.length, { timeout: 20_000 }).toBe(0);
    await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCount(0);
    await page.goto(`${webOrigin}/messages?person=page-17`);
    await expect(draft).toHaveValue("");

    await page.getByRole("button", { name: "More options for Page Fixture 18" }).click();
    await page.getByRole("button", { name: "Delete chat", exact: true }).click();
    await dialog.getByRole("button", { name: "Delete chat", exact: true }).click();
    await expect(page.getByRole("button", { name: /^Page Fixture 18/ })).toHaveCount(0);

    await page.getByRole("button", { name: "Messaging", exact: true }).click();
    const drawer = page.getByRole("dialog", { name: "Messaging" });
    await drawer.getByRole("button", { name: "More options for Page Fixture 19" }).click();
    await drawer.getByRole("button", { name: "Delete chat", exact: true }).click();
    await dialog.getByRole("button", { name: "Delete chat", exact: true }).click();
    await expect(drawer).toBeHidden();
    await expect(page.getByRole("button", { name: /^Page Fixture 19/ })).toHaveCount(0);
    await Promise.all([page.close(), otherPage.close()]);
    await expect.poll(async () => (await (await request("page-16", "conversations/page-19")).json()).messages.length, { timeout: 20_000 }).toBe(0);
    expect(await (await request("page-17", "conversations/page-16")).json())
      .toMatchObject({ messages: [expect.objectContaining({ text: "Keep my copy" })] });
  } finally {
    await Promise.all([context.unrouteAll({ behavior: "ignoreErrors" }), secondDevice.unrouteAll({ behavior: "ignoreErrors" })]);
    await Promise.all([context.close(), secondDevice.close()]);
  }
});

test("message deletion scope and 60-hour window are enforced", async () => {
  const sender = "page-00";
  const recipient = "page-20";
  const senderHistory = `conversations/${recipient}`;
  const recipientHistory = `conversations/${sender}`;
  const sent = await send(sender, recipient, "Remove this for everyone");
  expect(sent.status).toBe(200);
  const { position } = await sent.json();
  expect((await request(recipient, `${recipientHistory}/messages/${position}?forEveryone=true`, "DELETE")).status).toBe(404);
  expect((await request(sender, `${senderHistory}/messages/${position}?forEveryone=true`, "DELETE")).status).toBe(204);
  for (const [user, path] of [[sender, senderHistory], [recipient, recipientHistory]]) {
    expect(await (await request(user, path)).json()).toMatchObject({
      messages: [expect.objectContaining({ position, text: "", isDeleted: true, isRead: true })],
      waitingCount: 0,
    });
  }
  expect((await request(recipient, `${recipientHistory}/messages/${position}`, "DELETE")).status).toBe(204);
  expect(await (await request(recipient, recipientHistory)).json()).toMatchObject({ messages: [] });

  const fullLength = "x".repeat(10_000);
  const expired = await send(sender, recipient, fullLength);
  expect(expired.status).toBe(200);
  const old = await expired.json();
  expect((await request("chat-admin", `fixture/expire-message/${sender}/${recipient}/${old.position}`, "POST")).status).toBe(204);
  expect((await request(sender, `${senderHistory}/messages/${old.position}?forEveryone=true`, "DELETE")).status).toBe(404);
  expect((await request(sender, `${senderHistory}/messages/${old.position}?forEveryone=false`, "DELETE")).status).toBe(204);
  expect(await (await request(sender, senderHistory)).json()).toMatchObject({
    messages: [expect.objectContaining({ position, text: "", isDeleted: true })],
  });
  expect(await (await request(recipient, recipientHistory)).json())
    .toMatchObject({ messages: [expect.objectContaining({ text: fullLength, isWaiting: false })] });

  const waiting = await send(sender, recipient, "Queued text to delete");
  expect(waiting.status).toBe(200);
  const queued = await waiting.json();
  expect(queued.isWaiting).toBe(true);
  expect((await request(sender, `${senderHistory}/messages/${queued.position}?forEveryone=true`, "DELETE")).status).toBe(204);
  expect(await (await request(recipient, recipientHistory)).json()).toMatchObject({
    messages: [expect.objectContaining({ text: fullLength }),
      expect.objectContaining({ position: queued.position, text: "", isDeleted: true, isRead: true })],
    waitingCount: 0,
  });
});

test("Delete now closes whole-chat Undo and preserves newer messages", async () => {
  const owner = "page-11";
  const peer = "page-14";
  const conversation = `conversations/${peer}`;
  const original = await send(peer, owner, "Before Delete now");
  expect(original.status).toBe(200);
  const { position: through } = await original.json();
  const scheduled = await request(owner, `${conversation}/deletion`, "POST", { through });
  expect(scheduled.status).toBe(200);
  const deletion = await scheduled.json();
  const path = `deletions/${deletion.id}`;
  expect((await request(peer, `${path}/confirm`, "POST")).status).toBe(404);
  expect((await send(peer, owner, "After the original cutoff")).status).toBe(200);
  expect((await request(owner, `${path}/confirm`, "POST")).status).toBe(204);
  expect((await request(owner, path, "DELETE")).status).toBe(404);
  const readDeletion = async () => {
    const entries = await (await request(owner, "deletions")).json();
    return entries.find((entry: { id: string }) => entry.id === deletion.id);
  };
  await expect.poll(readDeletion, { timeout: 20_000 }).toMatchObject({ status: 1, through });
  expect(Date.parse((await readDeletion()).deadline)).toBeLessThan(Date.parse(deletion.deadline));
  expect((await request(owner, `${path}/confirm`, "POST")).status).toBe(204);
  expect(await (await request(owner, conversation)).json()).toMatchObject({
    messages: [expect.objectContaining({ text: "After the original cutoff" })],
  });
  expect(await (await request(peer, `conversations/${owner}`)).json()).toMatchObject({
    messages: [expect.objectContaining({ text: "Before Delete now" }),
      expect.objectContaining({ text: "After the original cutoff" })],
  });
});

test("individual message deletion can be undone before waiting messages are promoted", async () => {
  const sender = "page-10";
  const recipient = "page-20";
  const senderHistory = `conversations/${recipient}`;
  const recipientHistory = `conversations/${sender}`;
  const sent = await send(sender, recipient, "A".repeat(10_000));
  expect(sent.status).toBe(200);
  const { position } = await sent.json();
  expect((await request(sender, `${senderHistory}/messages/${position}`, "DELETE")).status).toBe(204);
  const waiting = await send(sender, recipient, "Waiting for space");
  expect(waiting.status).toBe(200);
  expect(await waiting.json()).toMatchObject({ isWaiting: true });

  const schedule = async () => {
    const response = await request(recipient, `${recipientHistory}/messages/${position}/deletion`, "POST");
    expect(response.status).toBe(200);
    const deletion = await response.json();
    expect(deletion).toMatchObject({ isMessage: true, through: position });
    return `deletions/${deletion.id}`;
  };
  const undoPath = await schedule();
  expect((await request(recipient, `${undoPath}/confirm`, "POST")).status).toBe(404);
  expect(await (await request(recipient, recipientHistory)).json()).toMatchObject({ messages: [], waitingCount: 1 });
  expect((await request(sender, undoPath, "DELETE")).status).toBe(404);
  expect((await request(recipient, undoPath, "DELETE")).status).toBe(204);
  expect(await (await request(recipient, recipientHistory)).json())
    .toMatchObject({ messages: [expect.objectContaining({ position })], waitingCount: 1 });

  const expiredUndoPath = await schedule();
  await expect.poll(async () => {
    const history = await (await request(recipient, recipientHistory)).json();
    return history.messages?.map((message: { text: string }) => message.text);
  }, { timeout: 20_000 }).toEqual(["Waiting for space"]);
  expect((await request(recipient, expiredUndoPath, "DELETE")).status).toBe(404);
  expect(await (await request(sender, senderHistory)).json())
    .toMatchObject({ messages: [expect.objectContaining({ text: "Waiting for space", isWaiting: false })] });
});

test("browser retries a failed chat deletion without changing its cutoff", async ({ browser, baseURL }) => {
  test.setTimeout(150_000);
  const context = await browser.newContext();
  try {
    const webOrigin = new URL(baseURL!).origin;
    await connectBrowser(context, "page-20", webOrigin);
    const original = await send("page-12", "page-20", "Original message");
    expect(original.status).toBe(200);
    const { position: cutoff } = await original.json();
    const page = await context.newPage();
    await page.goto(`${webOrigin}/messages?person=page-12`);
    await page.getByRole("button", { name: "Chat options", exact: true }).click();
    await page.getByRole("button", { name: "Delete chat", exact: true }).click();
    const confirm = page.getByRole("dialog", { name: "Delete chat" }).getByRole("button", { name: "Delete chat" });
    await expect(confirm).toBeEnabled();
    expect((await request("chat-admin", "fixture/fail-next-deletion", "POST")).status).toBe(204);
    await confirm.click();
    const retry = page.getByRole("button", { name: "Retry deletion", exact: true });
    await expect(retry).toBeVisible({ timeout: 25_000 });
    await expect(page.getByRole("button", { name: /^Page Fixture 12/ })).toBeVisible();
    expect((await send("page-12", "page-20", "New message")).status).toBe(200);
    const clickRetry = async () => {
      const [response] = await Promise.all([
        page.waitForResponse((response) => response.request().method() === "POST"
          && /\/api\/messaging\/deletions\/[^/]+\/retry$/.test(new URL(response.url()).pathname)),
        retry.click(),
      ]);
      expect(response.status()).toBe(204);
      return response;
    };
    // Hold status refreshes so the accepted retry can be observed before the worker's result.
    let releaseStatus!: () => void;
    const statusGate = new Promise<void>((resolve) => { releaseStatus = resolve; });
    await context.route((url) => url.pathname === "/api/messaging/deletions", async (route) => {
      await statusGate;
      await route.fallback();
    });
    try {
      expect((await request("chat-admin", "fixture/fail-next-deletion", "POST")).status).toBe(204);
      await clickRetry();
      await expect(page.getByRole("status").filter({ hasText: "Deleting chat…" })).toBeVisible();
      await expect(retry).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCount(0);
    } finally {
      releaseStatus();
    }
    await expect(page.getByRole("alert").filter({ hasText: "The deletion failed again." })).toBeVisible();
    await expect(page.getByRole("button", { name: "Keep chat", exact: true })).toBeEnabled();
    const retryResponse = await clickRetry();
    const deletionId = new URL(retryResponse.url()).pathname.split("/").at(-2);
    await expect.poll(async () => {
      const [deletions, history] = await Promise.all([
        request("page-20", "deletions").then((response) => response.json()),
        request("page-20", "conversations/page-12").then((response) => response.json()),
      ]);
      const deletion = deletions.find((entry: { id: string }) => entry.id === deletionId);
      return {
        status: deletion?.status,
        through: deletion?.through,
        messages: history.messages?.map((message: { text: string }) => message.text),
      };
    }, { timeout: 25_000 }).toEqual({ status: 1, through: cutoff, messages: ["New message"] });
    await expect(retry).toHaveCount(0);
  } finally {
    await context.unrouteAll({ behavior: "ignoreErrors" });
    await context.close();
  }
});

test("browser keeps a failed deletion across devices and supports message deletion", async ({ browser, baseURL }) => {
  test.setTimeout(150_000);
  const context = await browser.newContext();
  const secondDevice = await browser.newContext();
  try {
    const webOrigin = new URL(baseURL!).origin;
    await connectBrowser(context, "page-20", webOrigin);
    expect((await send("page-13", "page-20", "New message")).status).toBe(200);
    const page = await context.newPage();
    await page.goto(`${webOrigin}/messages?person=page-13`);
    const confirm = page.getByRole("dialog", { name: "Delete chat" }).getByRole("button", { name: "Delete chat" });
    const retry = page.getByRole("button", { name: "Retry deletion", exact: true });
    const composer = page.getByPlaceholder("Type a message");
    await composer.fill("Draft to keep");
    const secondConnection = await connectBrowser(secondDevice, "page-20", webOrigin);
    const otherPage = await secondDevice.newPage();
    await otherPage.goto(`${webOrigin}/messages?person=page-13`);
    await expect.poll(() => secondConnection.connected).toBe(true);
    const otherComposer = otherPage.getByRole("textbox", { name: "Message" });
    await otherComposer.fill("Draft on second device");
    await page.getByRole("button", { name: "Chat options", exact: true }).click();
    await page.getByRole("button", { name: "Delete chat", exact: true }).click();
    expect((await request("chat-admin", "fixture/fail-next-deletion", "POST")).status).toBe(204);
    await confirm.click();

    const keep = page.getByRole("button", { name: "Keep chat", exact: true });
    const otherKeep = otherPage.getByRole("button", { name: "Keep chat", exact: true });
    await expect(keep).toBeVisible({ timeout: 25_000 });
    await expect(otherKeep).toBeVisible();
    const changesBeforeKeep = secondConnection.conversationChanges;
    await keep.click();
    await expect(retry).toHaveCount(0);
    await expect.poll(() => secondConnection.conversationChanges).toBeGreaterThan(changesBeforeKeep);
    await expect(otherKeep).toHaveCount(0);
    await page.getByRole("button", { name: /^Page Fixture 13/ }).click();
    await otherPage.getByRole("button", { name: /^Page Fixture 13/ }).click();
    await expect(keep).toHaveCount(0);
    await expect(page.getByText("New message", { exact: true }).last()).toBeVisible();
    await expect(composer).toHaveValue("Draft to keep");
    await expect(otherPage.getByRole("log")).toContainText("New message");
    await expect(otherComposer).toHaveValue("Draft on second device");

    const sent = await send("page-20", "page-13", "Remove on both sides");
    expect(sent.status).toBe(200);
    const { position } = await sent.json();
    await page.getByRole("button", { name: `Delete message ${position}`, exact: true }).click();
    await page.getByRole("button", { name: "Delete for everyone", exact: true }).click();
    await expect(page.getByRole("log")).not.toContainText("Remove on both sides");
    await expect(page.getByRole("log")).toContainText("This message was deleted");
    await expect(otherPage.getByRole("log")).toContainText("This message was deleted");
    const peerHistory = await (await request("page-13", "conversations/page-20")).json();
    expect(peerHistory.messages).toContainEqual(expect.objectContaining({ position, text: "", isDeleted: true }));

    const expiring = await send("page-20", "page-13", "Keep after the window closes");
    expect(expiring.status).toBe(200);
    const expiringMessage = await expiring.json();
    const expiringDelete = page.getByRole("button", { name: `Delete message ${expiringMessage.position}`, exact: true });
    await expect(expiringDelete).toBeVisible();
    await page.clock.setFixedTime(new Date(Date.parse(expiringMessage.sentAt) + 60 * 60 * 60 * 1000 - 5_000));
    await expiringDelete.click();
    const messageDialog = page.getByRole("dialog", { name: "Delete message", exact: true });
    const deleteForEveryone = messageDialog.getByRole("button", { name: "Delete for everyone" });
    await expect(deleteForEveryone).toBeVisible();
    await expect(messageDialog.getByRole("status")).toContainText("The 60-hour window has expired.");
    await expect(deleteForEveryone).toHaveCount(0);
    await page.clock.setFixedTime(Date.now());
    await messageDialog.getByRole("button", { name: "Delete for me" }).click();
    await expect(page.getByRole("log")).not.toContainText("Keep after the window closes");
    await expect(page.getByText("Message removed from your chat.", { exact: true })).toBeVisible();
    const countdown = page.getByText(/^[1-9]\d*s$/).and(page.locator('span[aria-hidden="true"]'));
    await expect(countdown).toBeVisible();
    const initialCountdown = await countdown.textContent();
    await page.clock.setFixedTime(Date.now() + 2_000);
    await expect(countdown).not.toHaveText(initialCountdown!);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(page.getByRole("log")).toContainText("Keep after the window closes");

    await page.clock.setFixedTime(Date.now());
    await expiringDelete.click();
    await messageDialog.getByRole("button", { name: "Delete for me" }).click();
    await expect(countdown).toBeVisible();
    await page.clock.setFixedTime(Date.now() + 10_000);
    await expect(page.getByRole("status").filter({ hasText: "Undo expired. Deleting message" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCount(0);
    await expect(countdown).toHaveCount(0);
    await expect.poll(async () => {
      const response = await request("page-20", "deletions");
      const deletions = await response.json();
      return deletions.some((entry: { isMessage: boolean; through: number; status: number }) =>
        entry.isMessage && entry.through === expiringMessage.position && entry.status === 1);
    }).toBe(true);
    expect((await (await request("page-13", "conversations/page-20")).json()).messages)
      .toContainEqual(expect.objectContaining({ position: expiringMessage.position }));
  } finally {
    await context.unrouteAll({ behavior: "ignoreErrors" });
    await secondDevice.unrouteAll({ behavior: "ignoreErrors" });
    await context.close();
    await secondDevice.close();
  }
});

test("message deletion preview is shortened and hidden after leaving the chat", async ({ browser, baseURL }) => {
  const context = await browser.newContext();
  try {
    const webOrigin = new URL(baseURL!).origin;
    const text = "Keep this message private. ".repeat(4).trim();
    const sent = await send("page-14", "page-15", text);
    expect(sent.status).toBe(200);
    const { position } = await sent.json();
    await connectBrowser(context, "page-14", webOrigin);
    const page = await context.newPage();
    await page.goto(`${webOrigin}/messages?person=page-15`);
    await page.getByRole("button", { name: `Delete message ${position}`, exact: true }).click();
    await page.getByRole("button", { name: "Delete for me", exact: true }).click();

    const undo = page.getByRole("button", { name: "Undo", exact: true });
    const preview = text.slice(0, 80) + "…";
    await expect(undo).toHaveAccessibleDescription(preview);
    await expect(page.getByText(preview, { exact: true })).toBeVisible();
    await page.evaluate(() => window.history.replaceState(null, "", "/messages"));
    await expect(page.getByText(preview, { exact: true })).toHaveCount(0);
    await expect(undo).toHaveAccessibleDescription("");
    await undo.click();
    await page.evaluate(() => window.history.replaceState(null, "", "/messages?person=page-15"));
    await expect(page.getByRole("log")).toContainText(text);
  } finally {
    await context.unrouteAll({ behavior: "ignoreErrors" });
    await context.close();
  }
});

test("admin browser opens the message report queue and resolves a report", async ({ browser, baseURL }) => {
  test.setTimeout(150_000);
  const sent = await send("page-04", "page-05", "Message evidence for review");
  expect(sent.status).toBe(200);
  const message = await sent.json();
  expect((await request("page-05", `conversations/page-04/messages/${message.position}/report`, "POST",
    { reason: 2, description: "Context for review" })).status).toBe(204);

  const context = await browser.newContext();
  try {
    const webOrigin = new URL(baseURL!).origin;
    await connectBrowser(context, "chat-admin", webOrigin);
    const page = await context.newPage();
    await page.goto(`${webOrigin}/messages`);
    await page.getByRole("link", { name: "Message reports" }).click();
    await expect(page).toHaveURL(/\/messages\/reports$/, { timeout: 60_000 });
    const entry = page.getByRole("listitem").filter({ hasText: "Message evidence for review" });
    await expect(entry.getByText("Context for review")).toBeVisible();
    await entry.getByLabel("Resolution note (optional)").fill("Checked the reported context");
    await entry.getByRole("button", { name: "Mark resolved" }).click();
    await expect(entry).toHaveCount(0);
    await expect(page.getByText("Report resolved.")).toBeVisible();
    await page.getByRole("button", { name: "Resolved", exact: true }).click();
    await expect(entry.getByText("Checked the reported context")).toBeVisible();
    await expect(entry.getByText("Chat Admin", { exact: true })).toBeVisible();
  } finally {
    await context.unrouteAll({ behavior: "ignoreErrors" });
    await context.close();
  }
});
