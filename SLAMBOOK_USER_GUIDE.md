# Slambook user guide and test order

Slambook lets you write a set of questions, send them to someone you follow, and read the response once they submit it. The screen now uses the authenticated .NET API. Records from the earlier browser demo are local to the old demo and do not appear in the live notebook.

## 1. Test the screen in this order

Start Next.js and the .NET API. Use two separate browser profiles or different browsers to sign in as A and B. Have each account follow the other through the app’s regular follow feature. In **Slambook privacy**, confirm that B accepts invitations and that neither account has blocked the other. Slambook uses existing follow relationships.

1. **Create and save a draft as A.** Open `/slambook` → **Create new slambook**, enter “Weekend memories test”, and click **Save draft**. The book appears in **Drafts**.
2. **Add questions and make the book ready.** Choose **Drafts** → **Resume editing** → **Add template question**. Mark it **Required**. Click **Preview slambook** → **Back to editing** → **Save as ready**. The book moves to **My Slambooks**. A ready book needs at least one valid question.
3. **Invite B.** On your book, click **Invite friends**, check B, and click **Send invitation (1)**. **Sent Requests** should show a pending invitation. If B is missing, check the mutual follows, invitation preference, and blocks.
4. **Save an answer draft as B.** Open B’s **Received Requests** → **Open invitation** for the test book. Refresh the page if the invitation has just been sent. Enter a sample answer and click **Save answer draft**. The invitation appears under **Drafts**. A can see the invitation status in **Sent Requests** but cannot see B’s draft answers.
5. **Submit as B.** Open **Drafts** → **Open invitation**, check the saved text, and click **Submit answers**. Use **Review answers** for an optional preview.
6. **Edit and check the receipt.** As B, go to **Completed Responses** → **My submissions** → **Read response**. While it shows **Unread** and the first submission was less than 30 minutes ago, click **Edit response** → **Resend response**. Then as A, open **Completed Responses** → **From friends** → **Read response**. Verify A sees the latest answers. When B's list refreshes, B should see the read timestamp and the response should be locked for editing.
7. **Test cancel, decline, and reply separately.** Send fresh invitations. A can use **Sent Requests** → **View details** → **Cancel invitation** and confirm. B can use **Received Requests** → **Open invitation** → **Decline invitation** and confirm. B can use **Send a slambook back** from an invitation to choose or create a ready book and invite A.
8. **Test privacy last.** Toggle **Accept Slambook invitations** off as B and verify B disappears from A’s picker. Restore the preference. To test blocking, open an existing invitation, choose **Block Slambook invitations** and confirm **Block invitations**. Check **Slambook privacy** → **Blocked people** and use **Unblock** to restore eligibility.

## 2. What each control does and which endpoint it calls

The API paths below start with `/api/slambook`. Typing, previews, and switching tabs use local UI state. Book and invitation lists load when the page opens and refresh after changes.

| UI control | What it does | API request or local action |
| --- | --- | --- |
| Open Slambook / **Try again** | Opens the notebook or retries loading it after an error. | `GET /books`, `GET /invitations` |
| **My Slambooks** | Shows your ready books. | Filters the loaded books locally |
| **Drafts** | Shows unfinished books and received invitations with a saved answer draft. | Filters the loaded books and invitations locally |
| **Received Requests** / **Sent Requests** | Shows invitations addressed to you or sent by you. | Filters the loaded invitations locally |
| **Completed Responses**, search, **All responses**, **From friends**, **My submissions** | Shows submitted responses and filters by friend, title, or direction. | Filters the loaded invitations locally |
| **Create new slambook** / **Start a slambook** / **Create a slambook** | Opens a blank editor. | None until you save |
| **Edit** / **Resume editing** | Opens an existing book in the editor. | Uses the book from `GET /books` |
| **Add template question**, **Add custom question**, question type, **Required**, arrows, trash icon | Adds a prewritten or blank question, changes answer format or required status, moves a question, or deletes it from the editor. | None until you save |
| **Preview slambook** / **Back to editing** | Toggles between the recipient’s question layout and the editor. | None |
| **Save draft** / **Save as ready** | Saves the book with status `draft` or `ready`. | `POST /books` for a new book or `PUT /books/{bookId}` for an existing book |
| **Invite friends**, **Search eligible friends**, recipient checkboxes, personal message | Opens the picker, filters eligible contacts, selects recipients, and stages an optional message. | `GET /eligible-recipients` on opening. Search, selection, and typing are local. |
| **Send invitation (1)** / **Send invitations (N)** | Creates pending invitations for selected recipients and opens **Sent Requests**. | `POST /invitations` |
| **Latest from …** / **Open invitation** / **View details** / **Read response** | Opens the selected invitation, answer form, or submitted response based on status and your role. | `GET /invitations/{invitationId}` |
| **Save answer draft** | Saves partial answers for the recipient to resume. | `PUT /invitations/{invitationId}/draft` |
| **Review answers** / **Back to answers** | Checks required answers and previews the submission, or returns to editing. | None |
| **Submit answers** | Completes the invitation so both participants can read the response. | `POST /invitations/{invitationId}/submit` |
| **Edit response** / **Resend response** | Edits the existing response within 30 minutes of the first submission, while it is unread. | `PUT /invitations/{invitationId}/response` on resend |
| **Unread** / **Read** | Shows the person who answered whether the book owner opened the completed response. | The owner's completed `GET /invitations/{invitationId}` records the first open. The list and detail return the receipt. |
| **Cancel invitation** / **Decline invitation** | Opens confirmation. The second click closes the pending invitation and clears any draft. **Go back** returns to details. | `POST /invitations/{invitationId}/cancel` or `POST /invitations/{invitationId}/decline` on confirmation |
| **Send a slambook back** | Lets the recipient choose a ready book or create one, with the original sender preselected when eligible. | The final **Send invitation** calls `POST /invitations` |
|  dialog **×**, success message **×**, **Back to feed**, **Sign in** | Closes a dialog, dismisses a message, or navigates to the feed or sign-in page. | None for Slambook |
| **Slambook privacy** / **Accept Slambook invitations** | Shows your invitation preference and blocked people. Changing the toggle saves immediately. | `GET /privacy` / `PUT /privacy` |
| **Block Slambook invitations** / **Block invitations** | Opens confirmation from invitation details. Confirming prevents new invitations between both accounts and closes pending ones. | `PUT /privacy/blocks/{userId}` on confirmation |
| **Unblock** | Removes a person from your blocked list in Slambook privacy. | `DELETE /privacy/blocks/{userId}` |

## 3. Test the real API in this order

Use the .NET API running against a development database with the `AddSlambook` migration applied. The repo’s test setup defaults to `http://localhost:7120`. Use two confirmed development accounts, A and B. Have A follow B and B follow A using the app’s regular follow feature. Both directions are required for Slambook eligibility. There is no **Add friend** button in Slambook. A block by either account or an opt-out by the recipient can also hide the recipient.

Use an API client with separate sessions for A and B, or use the existing Playwright API suite. For Playwright credentials and Visual Studio breakpoints, see [Slambook Playwright handoff](SLAMBOOK_PLAYWRIGHT.md). Its API-only command is `npm exec -- playwright test --project=api`. The authenticated frontend contract test verifies real book loading, saving, and account ownership.

1. **Authenticate and check the API.** Sign in each account with `POST /api/auth/login`. Use that account’s access token as `Authorization: Bearer <token>` on subsequent calls. As A, call `GET /api/slambook/books`. Expect `200` when signed in and `401` without a token.
2. **Check recipient eligibility before sending.** As A, call `GET /api/slambook/eligible-recipients?q=<B-name>` and find B in the returned items. If B is missing, check both follows and use `GET /api/slambook/privacy` as both accounts to check blocks and B’s `acceptInvitations` setting.
3. **Create a draft and make it ready.** As A, `POST /api/slambook/books` with a title, `status: "draft"`, and a question with a UUID `id`, `prompt`, `type: "short"`, `required: true`, and `options: []`. Expect `201`. Use the returned book ID and `version` to `PUT /api/slambook/books/{bookId}` with the full book input and `status: "ready"`. Expect `200`.
4. **Send and receive.** As A, `POST /api/slambook/invitations` with `bookId`, `recipientIds: [B's user ID]`, an optional `message`, and a UUID in the `Idempotency-Key` header. Expect `201` and save the returned invitation ID. As B, list pending invitations with `GET /api/slambook/invitations?direction=received&status=pending`, then open `GET /api/slambook/invitations/{id}`.
5. **Draft, submit, and verify.** As B, `PUT /api/slambook/invitations/{id}/draft` with the invitation’s current `version` and an `answers` object keyed by question UUID. Verify A’s detail request does not expose the draft. As B, use the latest version returned by the draft save or detail read and `POST /api/slambook/invitations/{id}/submit` with the answers. Expect `200`. Both accounts can now read the submitted response in the detail endpoint and find it using `GET /api/slambook/invitations?status=completed`.
6. **Test terminal states and privacy after the main flow.** Use fresh pending invitations to test sender cancellation and recipient decline. Pass the current invitation `version` in each request. The API also provides `GET` and `PUT /api/slambook/privacy` and `PUT` and `DELETE /api/slambook/privacy/blocks/{userId}`. You can also exercise these changes from Slambook privacy and invitation details.

If you receive a `409` on a book or invitation update, read the latest resource version and check its status before retrying. For a network retry of the same send, reuse its original idempotency key with the exact same payload. For an independent send, use a fresh key and ensure the book and recipient do not already have a pending or completed invitation.

See [Slambook backend contract](slambookbackend.md) for payloads, filters, and response rules.

