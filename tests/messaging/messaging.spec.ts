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
    socket.addEventListener("message", ({ data }) => client.send(data));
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
    await expect(bob.getByRole("button", { name: /Alice Browser/ }).getByText("Alice Browser"))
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
    await bob.getByRole("button", { name: /Alice Browser/ }).click();
    await bob.getByRole("button", { name: "Chat options" }).click();
    await bob.getByRole("button", { name: "Report message", exact: true }).click();
    const report = bob.getByRole("dialog", { name: "Report message" });
    await report.getByLabel("Message", { exact: true }).selectOption("10");
    await report.getByRole("button", { name: "Submit report" }).click();
    await expect(bob.getByText("Message reported.")).toBeVisible();

    await alice.getByRole("button", { name: "Delete message 10", exact: true }).click();
    await alice.getByRole("dialog", { name: "Delete message" }).getByRole("button", { name: "Delete message" }).click();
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
    await alice.getByRole("dialog", { name: "Delete message" }).getByRole("button", { name: "Delete message" }).click();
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
