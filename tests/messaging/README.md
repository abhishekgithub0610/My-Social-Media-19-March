# Messaging integration tests

The tests use the real controller, JWT authentication, SignalR hub, MediatR handlers, and SQL Server repositories. The fixture uses Windows authentication and requires permission to create and drop its generated temporary database on local SQL Server.

From the client repository, with the sibling API repository in its standard location:

1. Start the frontend with `npm.cmd run dev`, or use the dev server already running at `http://localhost:3000`. Set `MESSAGING_WEB_URL` if using a different URL.
2. Run `node tests/messaging/run.cjs`. Install Playwright Chromium if needed, or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to an installed Chromium executable.

The runner starts the isolated API on port 47381 and shuts it down after the tests. Browser messaging requests use that API. The browser test drops a real WebSocket connection to exercise reconnection and history synchronization. Run with `--grep browser` to repeat just that test with a fresh database.
