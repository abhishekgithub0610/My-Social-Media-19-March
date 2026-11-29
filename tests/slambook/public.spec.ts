import { expect, test } from "@playwright/test";

test("signed-out visitor gets the sign-in entry point", async ({ page }, info) => {
  const failures: string[] = [];
  const route = (value: string) => new URL(value).pathname;
  page.on("console", message => {
    if (message.type() === "error") failures.push("Browser console error");
  });
  page.on("pageerror", error => failures.push("Page error: " + error.name));
  page.on("requestfailed", request => failures.push(request.method() + " " + route(request.url())));
  try {
    await page.goto("/slambook");
    await expect(page.getByRole("link", { name: /sign in/i }).first()).toBeVisible();
  } finally {
    await info.attach("Browser diagnostics", { body: JSON.stringify(failures), contentType: "application/json" });
  }
});
