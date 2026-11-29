# Slambook Playwright handoff

## Approval checkpoint

The Playwright suite is prepared for review. Wait for approval before launching either suite. The configuration uses the existing Next.js instance at `http://localhost:3000` and the existing Visual Studio API at `http://localhost:7120`. It has no Playwright web-server launcher and never applies a migration.

The Slambook screen uses the authenticated .NET API. The frontend contract test verifies the initial books request and that an editor save persists for the owner. The signed-out test checks the Next.js entry point independently.

## Setup

1. Start the .NET API in Visual Studio Debug mode, using a development SQL Server database with `AddSlambook` applied. Start Next.js separately on port 3000.
2. Use two dedicated, confirmed development accounts. They must already follow each other and accept Slambook invitations. The suite creates uniquely named books and invitations and leaves those records for inspection. It does not change follow relationships.
3. Install Chromium if the Playwright browser is missing with `npx playwright install chromium`.
4. In the PowerShell window that will run Playwright, set credentials through prompts. Use PowerShell 7 for `-MaskInput`. Values live in that terminal environment and are not written to files.

```powershell
$env:SLAMBOOK_DEV_DB_CONFIRMED = '1'
$env:SLAMBOOK_A_EMAIL = Read-Host 'Account A email'
$env:SLAMBOOK_A_PASSWORD = Read-Host 'Account A password' -MaskInput
$env:SLAMBOOK_B_EMAIL = Read-Host 'Account B email'
$env:SLAMBOOK_B_PASSWORD = Read-Host 'Account B password' -MaskInput
```

The privacy project has an extra fixture guard. Set `SLAMBOOK_FRESH_PRIVACY_FIXTURE=1` only after confirming that B has no row in `dbo.SlambookPreferences`, no block of A, and neither direction has a pending invitation between the two accounts. Use an idle dedicated account pair. The test checks pending invitations and blocks through the API. The API cannot distinguish an absent preference row from an explicit enabled preference, so verify that row in the development database before opting in. The test creates its own preference and block, restores invitations to enabled, and removes only the block it created. The new preference row remains enabled.

## Commands

| Mode | Command |
| --- | --- |
| Interactive Chromium and Inspector | `npm run test:slambook:debug` |
| Slow headed, 450 ms by default | `npm run test:slambook:slow` |
| Normal headed | `npm run test:slambook:headed` |
| Headless | `npm run test:slambook` |
| Playwright UI | `npm run test:slambook:ui` |
| One test | `npm run test:slambook -- --grep "invitation lifecycle"` |
| Step through API only | `npm exec -- playwright test --project=api --debug` |
| Test-only privacy fixture | `npm run test:slambook:privacy` |
| Concurrency without breakpoints | `npm run test:slambook:concurrency` |
| HTML report | `npm run test:slambook:report` |

Set `$env:SLAMBOOK_SLOW_MO_MS = '750'` before slow mode to change the delay. The first approved run should use the interactive command and one worker. Open Inspector and Visual Studio side by side. Use **Step over** or **Resume** in Inspector to issue the next browser action, then **F5** in Visual Studio after inspecting a server breakpoint. Direct API calls appear as named Playwright steps and in the HTML report. Only browser scenarios render Chromium interactions.

Interactive mode uses one worker, zero retries and no overall, browser action, navigation, or API request deadline. Assertions use a five-minute timeout. Normal mode uses a 120-second test timeout, 20-second API timeout, 15-second browser action timeout, and 30-second navigation timeout. The shared Axios client does not set a request timeout in `src/shared/api/baseClient.ts`. JWT expiration, API hosting timeouts, and SQL timeouts can still matter when paused. Start a fresh run if a token expires. Debug with sequential tests first. A paused SQL write can hold locks, so keep concurrency tests for a separate run without breakpoints.

## Coverage and limits

| Phase 1 area | Implemented coverage |
| --- | --- |
| Auth and frontend | Signed-out entry point. Separate signed-in Chromium contexts for A and B, real book request and editor persistence assertions, refresh and ownership checks. |
| Books and questions | Owner-scoped list and update, draft creation, ready transition, empty required book and duplicate question ID rejection, stale version rejection, invalid page size, immutable invitation question snapshot. |
| Recipient and send workflow | Mutual eligibility prerequisite, self-invite rejection, atomic rejection when one batch recipient is invalid, missing key, identical replay, changed payload with reused key, duplicate pending invitation, real notification check. |
| Receive and complete | Question snapshot, required and unknown answers, role restrictions, private draft save/read, stale draft, submit and replay, changed resubmission, completed listing with sender/recipient and search filters. |
| Cancel, decline, privacy | Both terminal transitions and role restrictions, repeat calls, decline cooldown, opt-out, block/unblock and block-driven closure using the dedicated privacy fixture. |
| Concurrency | Two simultaneous sends yield one stored invitation. Competing draft writes with one version yield one saved answer. Separate command. |

Still pending are full real-API browser journeys for sending, receiving, answering, browsing memories, and privacy settings. Successful sends to several recipients, all question-type permutations, unrelated signed-in third-party detail checks, rate-limit exhaustion, cross-device behavior, and SQL failover are outside current coverage. The API project checks the available behavior via persisted API readbacks. It does not query database internals.

## Backend breakpoints in run order

Paths below are relative to the API repository. Line numbers were read from the live source. Use the action or method name if local edits move a line. Every Slambook action uses `IUserAccessor.GetUserId` in `MySocialMedia.Application/Services/UserAccessor.cs:16`. Writes share a serializable transaction at `MySocialMedia.Persistence/Repositories/SlambookRepository.cs:38`. Break at the transaction commit on line 51 to inspect state immediately before commit.

| Label | Exact file |
| --- | --- |
| C | `MySocialMedia.Api/Controllers/SlambookController.cs` |
| H | `MySocialMedia.Application/Features/Slambook/Contracts.cs` |
| R | `MySocialMedia.Persistence/Repositories/SlambookRepository.cs` |

| Scenario or browser action | HTTP and controller breakpoint | CQRS, MediatR and repository breakpoint | Expected response and database operation |
| --- | --- | --- | --- |
| A and B sign in | `POST /api/auth/login`, `MySocialMedia.Api/Controllers/AuthController.cs:80`, `Login` | `MySocialMedia.Application/Services/AuthService.cs:123`, `LoginAsync` | `200`, Identity lookup, credential validation and refresh session persistence. |
| Anonymous book list | `GET /api/slambook/books`, C:15 `Books` | Authorization middleware short-circuits | `401`. The controller breakpoint should not hit. |
| List owned books or open authenticated dashboard | `GET /api/slambook/books`, C:15 `Books` | `ListBooks`, `SlambookHandler.Handle` H:68, `ReadBooks` R:71 | `200` owner-only page or `400` invalid paging. Reads `SlambookBooks`. |
| Create draft/ready book or editor save | `POST /api/slambook/books`, C:19 `Create` | `SaveBook`, `SlambookHandler.Handle` H:78, `UpsertBook` R:140 and R:161 | `201` inserts a book, or `400` rejects invalid input before the write. |
| Mark ready and edit questions | `PUT /api/slambook/books/{id}`, C:23 `Update` | `SaveBook`, H:78, R:140 and R:161 | `200` updates status/questions and row version. Wrong owner `404`, stale version `409`. |
| Find eligible friend | `GET /api/slambook/eligible-recipients`, C:27 `Recipients` | `ListRecipients`, H:70, `ReadRecipients` R:80, `Eligible` R:93 | `200` searches users, reciprocal follows, preferences and blocks. |
| Read privacy | `GET /api/slambook/privacy`, C:62 `Privacy` | `GetPrivacy`, H:76, `Privacy` R:257 | `200` reads invitation preference and blocked users. |
| Send, replay and reject duplicate | `POST /api/slambook/invitations`, C:41 `Send` | `SendInvitations`, H:82, `Send` R:165, eligibility R:184, notification insert R:202, save R:213 | `201` creates an invitation, snapshots questions, and inserts the receipt and notification atomically. `200` replay returns existing IDs. `400` malformed/ineligible and `409` conflict leave no new send. |
| Check notification feed | `GET /api/Notifications`, `MySocialMedia.Api/Controllers/NotificationsController.cs:20` | `GetNotificationsQuery` → existing notification repository | `200` reads B’s notification feed. Identical send replay must not create another notification. |
| Read pending or completed detail | `GET /api/slambook/invitations/{id}`, C:36 `Invitation` | `GetInvitation`, H:74, `Detail` R:133, mapping R:310 | `200` for participant, `404` for missing resource. Draft answers only for the recipient. |
| Draft save and stale draft | `PUT /api/slambook/invitations/{id}/draft`, C:46 `Draft` | `SaveAnswers`, H:86, `Answer` R:217, validation R:221, write R:237 | `200` stores answers and draft timestamp. `400` invalid answer, `404` wrong actor, `409` stale or closed. |
| Submit and retry | `POST /api/slambook/invitations/{id}/submit`, C:50 `Submit` | `SaveAnswers`, H:86, `Answer` R:217 and R:237 | `200` persists completed status and submission timestamp. Exact replay succeeds. Invalid required answer `400`, conflicting retry `409`. |
| Search completed memories | `GET /api/slambook/invitations`, C:31 `Invitations` | `ListInvitations`, H:72, `ReadInvitations` R:101 | `200` participant-filtered query with status and search. Invalid status/direction `400`. |
| Cancel and decline | `POST /api/slambook/invitations/{id}/cancel` C:54 or `/decline` C:58 | `CloseInvitation`, H:88, `Close` R:241 and R:253 | `200` updates the status and clears any draft. Wrong actor `404`. |
| Opt out and restore | `PUT /api/slambook/privacy`, C:66 `SetPrivacy` | `SetPreference`, H:90, `Preference` R:269 and R:274 | `200` creates or updates the test-owned preference. Ineligible send is rejected. |
| Block and unblock | `PUT /api/slambook/privacy/blocks/{userId}` C:70 or `DELETE` C:74 | `SetBlock`, H:92, `Block` R:278, pending handling R:287, save R:298 | `200` adds or removes the test block. Blocking closes the test invitation and clears its draft. |

## Reports and triage

The HTML report records outcomes, durations, named API steps and allowlisted request/response summaries. Confidence in a failure classification comes from its evidence. A missing schema, login failure, or ineligible fixture is an environment problem until verified. A mismatched result from a correctly prepared request is a candidate application issue. A timeout while Visual Studio holds a breakpoint is a debugging interruption.

Signed-out failures capture a browser screenshot and trace. Authenticated projects attach route, method, status, failed-network metadata and console/page error markers. They keep raw traces, screenshots and storage-state files off because those can contain session values or personal content. Reports and test results are ignored by Git. Keep them local, and avoid verbose protocol logging with real credentials.

