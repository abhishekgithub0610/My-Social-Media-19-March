import { expect, test, type BrowserContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { apiTimeout, login } from "./support";

test("real frontend shows owned books and persists an editor submission", async ({ browser }, info) => {
  const contexts: BrowserContext[] = [];
  const network: object[] = [];
  try {
    const sessions = [await login("A", info), await login("B", info)];
    expect(sessions[0].id === sessions[1].id, "A and B are distinct accounts").toBe(false);
    const open = async (session: (typeof sessions)[number]) => {
      const context = await browser.newContext({ baseURL: "http://localhost:3000" });
      contexts.push(context);
      context.setDefaultTimeout(process.env.PWDEBUG === "1" ? 0 : 15_000);
      context.setDefaultNavigationTimeout(process.env.PWDEBUG === "1" ? 0 : 30_000);
      await context.addInitScript(({ id, name, role, accessToken }) => {
        if (location.origin === "http://localhost:3000") localStorage.setItem("auth-storage",
          JSON.stringify({ state: { user: { id, name, role }, accessToken }, version: 0 }));
      }, session);
      const page = await context.newPage();
      page.on("response", response => {
        const endpoint = new URL(response.url()).pathname;
        if (endpoint.startsWith("/api/slambook"))
          network.push({ method: response.request().method(), endpoint, status: response.status() });
      });
      page.on("requestfailed", request => network.push({ failed: true, method: request.method(), endpoint: new URL(request.url()).pathname }));
      page.on("console", message => { if (message.type() === "error") network.push({ console: "error" }); });
      page.on("pageerror", error => network.push({ pageError: error.name }));
      const books = page.waitForResponse(response => new URL(response.url()).pathname === "/api/slambook/books" &&
        response.request().method() === "GET", { timeout: apiTimeout }).catch(() => null);
      await page.goto("/slambook");
      await expect(page.getByRole("heading", { name: "Slambook", exact: true })).toBeVisible();
      expect(await page.getByLabel("Demo profile").count(),
        "The live notebook must use the signed-in account.").toBe(0);
      expect((await books)?.status(), "Slambook must load books from the real API.").toBe(200);
      return page;
    };
    const a = await open(sessions[0]);
    const b = await open(sessions[1]);
    const title = "PW UI " + randomUUID().slice(0, 8);
    await a.getByRole("button", { name: /create new slambook/i }).click();
    await a.getByLabel("Title", { exact: true }).fill(title);
    await a.getByRole("button", { name: /add template question/i }).click();
    const saved = a.waitForResponse(response => new URL(response.url()).pathname === "/api/slambook/books" &&
      response.request().method() === "POST", { timeout: apiTimeout });
    await a.getByRole("button", { name: /save as ready/i }).click();
    expect((await saved).status()).toBe(201);
    await a.reload();
    await expect(a.getByText(title, { exact: true })).toBeVisible();
    await b.reload();
    await expect(b.getByText(title, { exact: true })).toHaveCount(0);
  } finally {
    await info.attach("Authenticated browser diagnostics", { body: JSON.stringify(network, null, 2), contentType: "application/json" });
    await Promise.all(contexts.map(context => context.close()));
  }
});
