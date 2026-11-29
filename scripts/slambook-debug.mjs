import { createServer } from "node:http";

const upstream = "http://localhost:7120";
const port = 7350;
const routes = /^\/api\/(?:slambook(?:\/[^?#]*)?|auth\/login|Buddies\/[\da-f-]+\/follow|Notifications)(?:\?[^#]*)?$/i;
const page = `<!doctype html><html lang="en"><meta charset="utf-8">
<title>Slambook API debugger</title>
<style>
body{font:16px system-ui;background:#faf6f0;color:#302634;max-width:960px;margin:36px auto;padding:0 18px}
main,form{background:white;border:1px solid #e5dce5;border-radius:16px;padding:20px;margin-bottom:16px}
label{display:inline-grid;margin:5px;gap:5px}input,button{font:inherit;padding:8px;border-radius:7px}
button{margin-right:8px;cursor:pointer}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f4eff6;padding:14px;border-radius:8px}
</style>
<h1>Slambook API debugger</h1>
<p>Development data only. The runner creates test books, follows and invitations, and temporarily changes Account B’s invitation preference. Resume Visual Studio after each breakpoint.</p>
<form id="accounts">
<label>Account A email<input name="aEmail" type="email" autocomplete="off" required></label>
<label>Account A password<input name="aPassword" type="password" autocomplete="off" required></label>
<label>Account B email<input name="bEmail" type="email" autocomplete="off" required></label>
<label>Account B password<input name="bPassword" type="password" autocomplete="off" required></label>
<button>Prepare test run</button>
</form>
<main>
<p id="status" role="status">Enter two development accounts to prepare the steps.</p>
<pre id="request"></pre>
<button id="next" disabled>Run next request</button><button id="all" disabled>Run remaining automatically</button><button id="pause" disabled>Pause after current</button>
<pre id="response"></pre>
<ol id="history"></ol>
</main>
<script>
const api = "/api/slambook";
const uuid = () => crypto.randomUUID();
const qs = (id) => document.getElementById(id);
let steps = [], index = 0, busy = false, automatic = false;
const auth = {};
const books = {};
const invites = {};
const question = { id: uuid(), prompt: "What is your favourite memory of us?", type: "long", required: true, options: [] };
const answers = { [question.id]: "Our picnic when it started raining." };
const prefix = "Slambook debug " + new Date().toISOString();
const sendKey = uuid();
let initialPreference;
const endpoint = (branch, suffix = "") => api + "/invitations/" + invites[branch].id + suffix;
const payload = branch => ({ bookId: books[branch].id, recipientIds: [auth.B.id], message: "Please share a memory." });
function check(condition, message) { if (!condition) throw new Error(message); }
function add(name, actor, method, path, status, body, verify, headers) {
  steps.push({ name, actor, method, path, status, body, verify, headers });
}
function setup(form) {
  for (const actor of ["A", "B"]) {
    const body = { email: form.get(actor.toLowerCase() + "Email"), password: form.get(actor.toLowerCase() + "Password") };
    add("Sign in " + actor, null, "POST", "/api/auth/login", 200, () => body, result => {
      check(result?.accessToken, "Login response did not contain an access token.");
      const encoded = result.accessToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      const claims = JSON.parse(atob(encoded));
      const id = result.id ?? claims["http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier"] ?? claims.nameid ?? claims.sub;
      check(id, "Could not find the account ID.");
      auth[actor] = { token: result.accessToken, id, name: result.name };
      body.password = "";
    });
  }
  const bookBody = (branch, status) => ({ title: prefix + " " + branch, description: "Debugger test", status, questions: [question] });
  const create = (branch, status = "ready") => add("Create " + branch + " book", "A", "POST", api + "/books", 201, () => bookBody(branch, status), result => { books[branch] = result; });
  const send = (branch, key = uuid()) => add("Send " + branch + " invitation", "A", "POST", api + "/invitations", 201,
    () => payload(branch), result => { invites[branch] = { id: result[0] }; }, { "Idempotency-Key": key });
  const detail = (branch, actor, verify) => add("Read " + branch + " invitation", actor, "GET", () => endpoint(branch), 200, null, result => {
    if (actor === "B") invites[branch].version = result.version;
    verify?.(result);
  });
  const privacy = (accept, name) => add(name, "B", "PUT", api + "/privacy", 200, () => ({ acceptInvitations: accept instanceof Function ? accept() : accept }));
  const eligible = (allowed) => add(allowed ? "Verify B is eligible" : "Verify B is excluded", "A", "GET",
    () => api + "/eligible-recipients?size=50&q=" + encodeURIComponent(auth.B.name ?? ""), 200, null,
    result => check(result.items.some(person => person.id === auth.B.id) === allowed, "Unexpected eligibility for B."));
  add("List owned books", "A", "GET", api + "/books", 200);
  create("response", "draft");
  add("Mark book ready", "A", "PUT", () => api + "/books/" + books.response.id, 200,
    () => ({ ...bookBody("response", "ready"), version: books.response.version }), result => { books.response = result; });
  for (const [actor, target] of [["A", "B"], ["B", "A"]])
    add("Ensure mutual follow " + actor + " → " + target, actor, "POST", () => "/api/Buddies/" + auth[target].id + "/follow", [200, 400], () => ({}));
  add("Read B’s privacy", "B", "GET", api + "/privacy", 200, null, result => {
    initialPreference = result.acceptInvitations;
    check(!result.blocked.some(person => person.id === auth.A.id), "B already blocks A. Use a different test pair or unblock A before testing.");
  });
  privacy(false, "Opt B out");
  eligible(false);
  privacy(true, "Opt B back in for the test");
  eligible(true);
  send("response", sendKey);
  add("Replay the same send", "A", "POST", api + "/invitations", 200, () => payload("response"),
    result => check(result[0] === invites.response.id, "Replay returned a different invitation."), { "Idempotency-Key": sendKey });
  add("Reject duplicate invitation", "A", "POST", api + "/invitations", 409, () => payload("response"), null, { "Idempotency-Key": uuid() });
  add("List sent invitations", "A", "GET", api + "/invitations?direction=sent&status=pending", 200);
  add("List received invitations", "B", "GET", api + "/invitations?direction=received&status=pending", 200);
  detail("response", "B");
  add("Reject submission missing a required answer", "B", "POST", () => endpoint("response", "/submit"), 400,
    () => ({ version: invites.response.version, answers: {} }));
  add("Save B’s answer draft", "B", "PUT", () => endpoint("response", "/draft"), 200,
    () => ({ version: invites.response.version, answers }), result => { invites.response.version = result.version; });
  detail("response", "A", result => check(!result.answers && !result.draftSavedAt, "Draft leaked to the sender."));
  detail("response", "B", result => check(result.answers?.[question.id] === answers[question.id], "Draft was not preserved."));
  add("Submit B’s answers", "B", "POST", () => endpoint("response", "/submit"), 200,
    () => ({ version: invites.response.version, answers }), result => check(result.status === "completed", "Invitation was not completed."));
  add("List completed memories", "A", "GET", api + "/invitations?status=completed", 200);
  detail("response", "A", result => check(result.answers?.[question.id] === answers[question.id], "Submitted answer is missing."));
  add("Check notification feed", "B", "GET", "/api/Notifications", 200);
  for (const [branch, actor, expected] of [["cancel", "A", "cancelled"], ["decline", "B", "declined"]]) {
    create(branch); send(branch); detail(branch, "B");
    add(branch + " the invitation", actor, "POST", () => endpoint(branch, "/" + branch), 200,
      () => ({ version: invites[branch].version }), result => check(result.status === expected, "Unexpected invitation status."));
  }
  create("block"); send("block");
  add("Block A from B’s account", "B", "PUT", () => api + "/privacy/blocks/" + auth.A.id, 200);
  eligible(false);
  detail("block", "B", result => check(result.status === "declined", "Block did not close the invitation."));
  add("Unblock A", "B", "DELETE", () => api + "/privacy/blocks/" + auth.A.id, 200);
  eligible(true);
  privacy(() => initialPreference, "Restore B’s original invitation preference");
}
function display() {
  const step = steps[index];
  qs("next").disabled = qs("all").disabled = busy || !step;
  qs("pause").disabled = !automatic;
  if (!step) {
    if (steps.length) qs("status").textContent = "Completed all " + steps.length + " requests.";
    return;
  }
  qs("status").textContent = (index + 1) + " / " + steps.length + " · " + step.name;
  qs("request").textContent = (step.actor ? "Account " + step.actor + " · " : "") + step.method + " " +
    (typeof step.path === "function" ? step.path() : step.path);
  if (step.actor && step.body) qs("request").textContent += "\\n" + JSON.stringify(step.body(), null, 2);
}
async function run() {
  if (busy || !steps[index]) return;
  busy = true;
  display();
  const step = steps[index];
  try {
    qs("response").textContent = "Waiting for the .NET API. Resume Visual Studio if a breakpoint is active.";
    const path = typeof step.path === "function" ? step.path() : step.path;
    const response = await fetch("/relay" + path, {
      method: step.method,
      headers: { ...(step.body ? { "Content-Type": "application/json" } : {}), ...step.headers,
        ...(step.actor ? { Authorization: "Bearer " + auth[step.actor].token } : {}) },
      body: step.body ? JSON.stringify(step.body()) : undefined,
    });
    const raw = await response.text();
    let data;
    try { data = JSON.parse(raw); } catch { data = raw; }
    qs("response").textContent = "HTTP " + response.status + "\\n" +
      (path === "/api/auth/login" && response.ok ? "Login response hidden." : JSON.stringify(data, null, 2));
    check([step.status].flat().includes(response.status), "Expected HTTP " + step.status + ", got " + response.status);
    step.verify?.(data?.result);
    const item = document.createElement("li");
    item.textContent = step.name + " · HTTP " + response.status;
    qs("history").append(item);
    index++;
  } catch (error) {
    automatic = false;
    qs("response").textContent += "\\nStopped: " + error.message;
  } finally {
    busy = false;
    display();
  }
  if (automatic && steps[index]) setTimeout(run, 350);
  else { automatic = false; display(); }
}
qs("accounts").addEventListener("submit", event => {
  event.preventDefault();
  setup(new FormData(event.currentTarget));
  event.currentTarget.reset();
  event.currentTarget.hidden = true;
  display();
});
qs("next").onclick = run;
qs("all").onclick = () => { automatic = true; run(); };
qs("pause").onclick = () => { automatic = false; display(); };
</script></html>`;

createServer(async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  if (request.headers.host !== "127.0.0.1:" + port) {
    response.writeHead(400).end();
    return;
  }
  if (request.method === "GET" && request.url === "/") {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(page);
    return;
  }
  const path = request.url?.startsWith("/relay/") ? request.url.slice(6) : "";
  if (!routes.test(path) || request.headers["sec-fetch-site"] !== "same-origin" ||
      !["GET", "POST", "PUT", "DELETE"].includes(request.method)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const headers = {};
    for (const name of ["authorization", "content-type", "idempotency-key"])
      if (request.headers[name]) headers[name] = request.headers[name];
    const body = request.method === "GET" || request.method === "DELETE" ? undefined : request;
    const result = await fetch(upstream + path, { method: request.method, headers, body, duplex: "half", redirect: "manual" });
    response.writeHead(result.status, { "Content-Type": result.headers.get("content-type") ?? "text/plain" });
    response.end(await result.text());
  } catch {
    response.writeHead(502, { "Content-Type": "text/plain" }).end("Could not reach the local API at " + upstream);
  }
}).listen(port, "127.0.0.1", () => console.log("Slambook API debugger: http://127.0.0.1:" + port));
