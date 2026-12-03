const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { pipeline } = require("node:stream/promises");
const { chromium, expect } = require("@playwright/test");
const { yauzl, yazl } = require("../../node_modules/playwright-core/lib/utilsBundle.js");

const temp = __dirname;
const root = path.resolve(temp, "../..");
const api = "http://127.0.0.1:7323";
const web = "http://127.0.0.1:3323";
const endpoint = "/users/me/about";
const password = randomBytes(24).toString("hex") + "A!1";
const env = {
  ...process.env,
  ConnectionStrings__DefaultConnection: "Server=localhost;Database=MSM_ProfileAbout_E2E_20261203_B92E;Integrated Security=True;TrustServerCertificate=True",
  MSM_PROFILE_ABOUT_PASSWORD: password,
  ApiSettings__Secret: randomBytes(64).toString("hex"),
  ASPNETCORE_ENVIRONMENT: "Production",
  DOTNET_ENVIRONMENT: "Production",
  ASPNETCORE_URLS: api,
  AuthCookies__RefreshToken__ExpireDays: "1",
  AuthCookies__RefreshToken__HttpOnly: "true",
  AuthCookies__RefreshToken__Secure: "false",
  AuthCookies__RefreshToken__SameSite: "Lax",
  AuthCookies__RefreshToken__Path: "/",
  Logging__LogLevel__Default: "Warning",
};
const children = [];
let fixtureAttempted = false;

function database(command) {
  const result = spawnSync("dotnet", [path.join(temp, "bin/Release/net10.0/Fixture.dll"), command], {
    env, windowsHide: true, encoding: "utf8", timeout: 120000,
  });
  if (result.status !== 0) {
    const diagnostic = String(result.stderr).split(/\r?\n/).find(line => /^(Unhandled exception\.|  Message:)/.test(line));
    throw new Error("SQL " + command + " failed. " + (diagnostic ?? result.error?.code ?? ""));
  }
  if (result.stdout) console.log(result.stdout.trim());
}

function start(name, executable, args, cwd, childEnv) {
  const log = fs.openSync(path.join(temp, name + ".log"), "w");
  try {
    const child = spawn(executable, args, { cwd, env: childEnv, windowsHide: true, stdio: ["ignore", log, log] });
    children.push(child);
    return child;
  } finally {
    fs.closeSync(log);
  }
}

async function ready(child, url, status) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) throw new Error("Local application exited before becoming ready.");
    try {
      if ((await fetch(url, { signal: AbortSignal.timeout(1800), redirect: "manual" })).status === status) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error("Local application did not become ready: " + url);
}

async function request(url, method = "GET", token, body) {
  const headers = {};
  if (token) headers.Authorization = "Bearer " + token;
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch(api + "/api" + url, {
    method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(45000),
  }).catch(error => { throw new Error(method + " " + url + ": " + error.message); });
  return { status: response.status, body: await response.json().catch(() => null) };
}

async function login(account) {
  const result = await request("/auth/login", "POST", undefined, { email: account + "@profile-about-e2e.test", password });
  assert.equal(result.status, 200, "Fixture sign-in");
  assert.ok(result.body?.result?.accessToken, "Sign-in returned an access token");
  return result.body.result.accessToken;
}

async function verifyApi(alpha, beta) {
  const valid = { company: "Test Company", role: "Engineer", startDate: "2021-04-01", endDate: null };
  const add = endpoint + "/experience";
  assert.equal((await request(endpoint)).status, 401);
  assert.equal((await request(add, "POST", undefined, valid)).status, 401);
  console.log("PASS API requires authentication");
  for (const [dates, field] of [
    [{ startDate: "2999-04-01" }, "StartDate"],
    [{ endDate: "2020-03-01" }, "EndDate"],
  ]) {
    const rejected = await request(add, "POST", alpha, { ...valid, ...dates });
    assert.equal(rejected.status, 400);
    assert.ok(rejected.body.errors[field]);
  }
  assert.equal((await request(endpoint, "GET", alpha)).body.experience.length, 0);
  console.log("PASS API rejects future start dates and reversed dates without saving");
  const created = await request(add, "POST", alpha, valid);
  assert.equal(created.status, 201);
  assert.match(created.body.id, /^[0-9a-f-]{36}$/i);
  const entry = add + "/" + created.body.id;
  const rejectedUpdate = await request(entry, "PUT", alpha, { ...valid, endDate: "2020-03-01" });
  assert.equal(rejectedUpdate.status, 400);
  assert.ok(rejectedUpdate.body.errors.EndDate);
  assert.equal((await request(entry, "PUT", beta, { ...valid, role: "Unauthorized edit" })).status, 404);
  assert.equal((await request(entry, "DELETE", beta)).status, 404);
  assert.equal((await request(endpoint, "GET", beta)).body.experience.length, 0);
  assert.equal((await request(endpoint, "GET", alpha)).body.experience[0].role, valid.role);
  console.log("PASS API protects ownership on list, update, and delete");
  assert.equal((await request(entry, "DELETE", alpha)).status, 204);
}

async function safeTrace(raw, target, token) {
  try {
    const source = await new Promise((resolve, reject) => {
      yauzl.open(raw, { lazyEntries: true }, (error, zip) => error ? reject(error) : resolve(zip));
    });
    const dest = new yazl.ZipFile();
    const writing = pipeline(dest.outputStream, fs.createWriteStream(target));
    try {
      await new Promise((resolve, reject) => {
        source.on("error", reject);
        source.on("end", resolve);
        source.on("entry", entry => {
          const name = entry.fileName;
          if (!name.endsWith(".trace") && !name.startsWith("resources/page@")) {
            source.readEntry();
            return;
          }
          source.openReadStream(entry, async (error, stream) => {
            try {
              if (error) throw error;
              const chunks = [];
              for await (const chunk of stream) chunks.push(chunk);
              const data = Buffer.concat(chunks);
              dest.addBuffer(name.endsWith(".trace") ? Buffer.from(data.toString().replaceAll(token, "[redacted]")) : data, name);
              source.readEntry();
            } catch (failure) { reject(failure); }
          });
        });
        source.readEntry();
      });
    } finally {
      source.close();
      dest.end();
      await writing;
    }
  } finally {
    fs.rmSync(raw, { force: true });
  }
}

async function verifyBrowser(token) {
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ||
      "C:/Users/abhis/AppData/Local/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe",
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    page.setDefaultTimeout(45000);
    await page.route(url => ![web, api].includes(url.origin), route => route.abort());
    await page.addInitScript(accessToken => {
      localStorage.setItem("auth-storage", JSON.stringify({
        state: { user: { id: "50000000-0000-4000-8000-000000000001", email: "alpha@profile-about-e2e.test", role: "User" }, accessToken },
        version: 0,
      }));
    }, token);
    await page.context().tracing.start({ screenshots: true, snapshots: false, sources: false });
    try {
      await page.goto(web + "/profile/user/about", { timeout: 150000 });
      await page.getByRole("button", { name: "Add location" }).click();
      await expect(page.getByLabel("Lives in")).toBeFocused();
      const discardDialog = page.getByRole("dialog", { name: "Discard unsaved changes?" });
      const locationInput = page.getByRole("textbox", { name: "Lives in", exact: true });
      const cancelEditor = page.getByRole("button", { name: "Cancel", exact: true });
      await cancelEditor.click();
      await expect(discardDialog).toHaveCount(0);
      await page.getByRole("button", { name: "Add location" }).click();
      await locationInput.fill("Temporary draft");
      await page.keyboard.press("Escape");
      await expect(discardDialog).toBeVisible();
      await expect(page.getByRole("button", { name: "Keep editing" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(locationInput).toHaveValue("Temporary draft");
      await page.locator(".modal.show").click({ position: { x: 5, y: 5 } });
      await expect(discardDialog).toBeVisible();
      await page.getByRole("button", { name: "Keep editing" }).click();
      await locationInput.fill("");
      await cancelEditor.click();
      await expect(discardDialog).toHaveCount(0);
      await page.getByRole("button", { name: "Add location" }).click();
      await locationInput.fill("Discard me");
      await cancelEditor.click();
      await discardDialog.getByRole("button", { name: "Discard changes" }).click();
      await page.getByRole("button", { name: "Add location" }).click();
      await expect(locationInput).toHaveValue("");
      console.log("PASS clean and reverted drafts close immediately; Escape, backdrop, and Cancel protect edits");
      await page.getByLabel("Lives in").fill("Pune");
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page.getByText("Pune", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Add education" }).click();
      await expect(page.getByLabel("Education")).toBeFocused();
      await page.getByLabel("Education").fill("Example University");
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page.getByText("Example University", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Add workplace" }).click();
      await page.getByLabel("Company").fill("Example Workplace");
      await page.getByLabel("Role", { exact: true }).fill("Developer");
      await page.getByLabel("Start date").fill("2021-04-01");
      await page.getByRole("button", { name: "Save experience" }).click();
      await expect(page.getByRole("heading", { name: "Example Workplace" })).toBeVisible();
      console.log("PASS desktop direct actions open their editors and save via the real API");

      await page.setViewportSize({ width: 390, height: 844 });
      await page.reload({ timeout: 100000 });
      await expect(page.getByText("Pune", { exact: true })).toBeVisible();
      await expect(page.getByText("Example University", { exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Example Workplace" })).toBeVisible();
      for (const [action, field, value] of [
        ["Edit location", "Lives in", "Pune"],
        ["Edit education", "Education", "Example University"],
      ]) {
        await page.getByRole("button", { name: action }).click();
        const input = page.getByRole("textbox", { name: field, exact: true });
        await expect(input).toBeFocused();
        await expect(input).toHaveValue(value);
        assert.ok(await input.evaluate(element => element.selectionStart === 0 && element.selectionEnd === element.value.length));
        await page.getByRole("button", { name: "Cancel" }).click();
      }
      await page.getByRole("button", { name: "Edit workplace" }).click();
      await expect(page.getByLabel("Company")).toHaveValue("Example Workplace");
      const savedEntry = (await request(endpoint, "GET", token)).body.experience[0];
      const updateUrl = api + "/api" + endpoint + "/experience/" + savedEntry.id;
      const injectValidation = async route => {
        // Exercise backend rejection without changing the browser or API validation rules.
        const input = route.request().postDataJSON();
        const response = await route.fetch({ postData: { ...input, endDate: "2020-03-01" } });
        await route.fulfill({ response });
      };
      await page.getByLabel("Role", { exact: true }).fill("Draft Lead");
      await page.route(updateUrl, injectValidation);
      await page.getByRole("button", { name: "Save experience" }).click();
      await expect(page.getByLabel("End date")).toHaveAttribute("aria-invalid", "true");
      await expect(page.getByText("End date must be on or after the start date.")).toBeVisible();
      await expect(page.getByLabel("Start date")).toHaveAttribute("aria-invalid", "false");
      await page.unroute(updateUrl, injectValidation);
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(discardDialog).toBeVisible();
      await discardDialog.getByRole("button", { name: "Keep editing" }).click();
      await expect(page.getByLabel("Role", { exact: true })).toHaveValue("Draft Lead");
      await expect(page.getByText("End date must be on or after the start date.")).toBeVisible();
      console.log("PASS failed Experience save keeps the draft and validation error available");
      await page.getByLabel("Role", { exact: true }).fill("Senior Developer");
      await page.getByRole("button", { name: "Save experience" }).click();
      await expect(page.getByText("Senior Developer", { exact: true })).toHaveCount(2);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const stored = await request(endpoint, "GET", token);
      assert.equal(stored.body.details.education, "Example University");
      assert.equal(stored.body.experience[0].role, "Senior Developer");
      await page.locator("#profile-experience").getByRole("button", { name: "Remove", exact: true }).click();
      await page.getByRole("button", { name: "Remove experience", exact: true }).click();
      await expect(page.getByRole("button", { name: "Add workplace" })).toBeVisible();
      assert.equal((await request(endpoint, "GET", token)).body.experience.length, 0);
      console.log("PASS mobile reload preserves SQL-backed edits, and edit/remove refresh the current workplace");
      await page.context().tracing.stop();
    } catch (error) {
      await page.screenshot({ path: path.join(temp, "failure.png"), fullPage: true }).catch(() => {});
      const raw = path.join(temp, "failure-raw.zip");
      await page.context().tracing.stop({ path: raw });
      await safeTrace(raw, path.join(temp, "failure-trace.zip"), token).catch(() => {
        console.error("Could not retain a sanitized browser trace.");
      });
      throw error;
    }
  } finally {
    await browser.close();
  }
}

async function main() {
  if (process.argv.includes("--create")) database("create");
  if (process.argv.includes("--migrate") || process.argv.includes("--create")) database("migrate");
  if (process.argv.includes("--database-only")) return;
  database("verify");
  fixtureAttempted = true;
  database("seed");

  const apiDll = path.resolve(root, "../../Api/MySocialMedia-Api/MySocialMedia.Api/bin/Release/net10.0/MySocialMedia.Api.dll");
  const backend = start("api", "dotnet", [apiDll, "migrations", "--contentRoot", temp, "--urls", api], temp, env);
  await ready(backend, api + "/api" + endpoint, 401);
  const alpha = await login("alpha");
  const beta = await login("beta");
  console.log("PASS both dedicated fixture accounts authenticated");
  await verifyApi(alpha, beta);
  const frontendRoot = path.join(temp, ".web");
  fs.mkdirSync(frontendRoot, { recursive: true });
  for (const name of ["package.json", "tsconfig.json", "next.config.ts", "next-env.d.ts", "src", "public"]) {
    fs.cpSync(path.join(root, name), path.join(frontendRoot, name), { recursive: true });
  }
  if (!fs.existsSync(path.join(frontendRoot, "node_modules"))) {
    fs.symlinkSync(path.join(root, "node_modules"), path.join(frontendRoot, "node_modules"), "junction");
  }
  const frontend = start("web", process.execPath, [
    path.join(root, "node_modules/next/dist/bin/next"), "dev", "--webpack", "--hostname", "127.0.0.1", "--port", "3323",
  ], frontendRoot, { ...process.env, NEXT_PUBLIC_API_URL: api + "/api", NEXT_TELEMETRY_DISABLED: "1" });
  await ready(frontend, web + "/placeholder.jpg", 200);
  await verifyBrowser(alpha);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => {
  for (const child of children.reverse()) {
    if (child.exitCode === null && child.pid) {
      spawnSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true });
    }
  }
  if (fixtureAttempted) {
    try { database("cleanup"); }
    catch (error) { console.error(error.message); process.exitCode = 1; }
  }
});
