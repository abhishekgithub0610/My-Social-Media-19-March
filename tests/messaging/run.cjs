const { spawn } = require("node:child_process");
const { existsSync, writeFileSync } = require("node:fs");
const { setTimeout: delay } = require("node:timers/promises");

const artifactPath = "test-results/messaging-fixture";
const fixtureUrl = "http://127.0.0.1:47381/ready";

function start(command, args) {
  const child = spawn(command, args, { stdio: "inherit" });
  const done = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => resolve(code ?? 1));
  });
  return { child, done };
}

async function fixtureReady() {
  try {
    return (await fetch(fixtureUrl, { signal: AbortSignal.timeout(1000) })).ok;
  } catch {
    return false;
  }
}

async function run() {
  if (existsSync(`${artifactPath}/tokens.json`) || await fixtureReady()) {
    throw new Error("Stop the existing messaging test fixture before running the suite.");
  }
  const fixture = start("dotnet", [
    "run", "--project", "tests/messaging/MessagingFixture.csproj",
    "-c", "Release", "-p:NuGetAudit=false", "-p:RestoreIgnoreFailedSources=true",
    ...(process.env.MESSAGING_NO_RESTORE === "1" ? ["--no-restore"] : []),
  ]);
  try {
    const deadline = Date.now() + 180_000;
    while (!(await fixtureReady())) {
      if (fixture.child.exitCode !== null || Date.now() >= deadline) {
        throw new Error("The isolated messaging test API did not start.");
      }
      await Promise.race([delay(500), fixture.done]);
    }
    const tests = start(process.execPath, [
      "node_modules/@playwright/test/cli.js", "test", "--config", "playwright.messaging.config.ts", ...process.argv.slice(2),
    ]);
    process.exitCode = await tests.done;
  } finally {
    if (fixture.child.exitCode === null && existsSync(artifactPath)) {
      writeFileSync(`${artifactPath}/stop`, "");
    }
    const fixtureResult = await fixture.done;
    if (fixtureResult !== 0) process.exitCode = fixtureResult;
  }
}

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
