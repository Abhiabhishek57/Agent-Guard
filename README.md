# AgentGuard

A JavaScript policy gate that evaluates submitted AI agent tool requests before sandbox execution. It supports deterministic allow, block, and human-approval decisions and records the resulting activity for review.

Run `npm run dev` with Node.js 22.13 or newer and open `http://127.0.0.1:8787` for the local demo. The [interview walkthrough](docs/interview-guide.md) covers the three policy outcomes, audit evidence, architecture questions, and verification results.

## Install the browser extension

Download and extract the [repository ZIP](https://github.com/Abhiabhishek57/Agent-Guard/archive/refs/heads/main.zip), or use your Git checkout. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge, enable **Developer mode**, choose **Load unpacked**, and select the **extension** folder containing `manifest.json`.

Open AgentGuard from the extensions menu and click **Evaluate request** to try the sample. You can also highlight a complete JSON tool request on a webpage, right-click, and choose **Review tool request in AgentGuard**. To try approval, use:

```json
{"tool":"send_email","arguments":{"to":"reviewer@example.com","subject":"Sample","body":"Hello"}}
```

The extension evaluates submitted requests offline using the same policy as the Worker. Decisions and sanitized history stay in the browser profile. Approval enables a separate simulated execution. Actions performed independently by websites or agents are outside its scope.

## Current implementation

This version implements deterministic policy decisions on the server, an approval queue, sandbox tool execution, and persistent request/audit records. The web console includes a request editor, sample scenarios, decision explanations, searchable activity, and JSON export.

This is a newly built prototype based on the earlier AgentGuard design. It uses JavaScript and Cloudflare Workers with D1 storage. The earlier Python, OpenAI API and Supabase architecture was a design discussion; those integrations are not implemented in this version.

## Try it

1. Open the private deployment and sign in with the owning account.
2. In **Policy lab**, evaluate `list_files` with `{"path":"/workspace"}`.
3. Choose **Execute in sandbox** to receive fixture results.
4. Try **Protected file** to see a block, or **Email approval** to review an approval request.
5. Approve or reject email requests in **Approvals**. Approval permits a separate sandbox execution.
6. Review **Audit log** or export the saved activity as JSON.

Use sample data only. Email recipient, subject and body are redacted before storage. Restricted paths are replaced by a placeholder. There is no automatic email delivery or real filesystem access.

## Implemented rules

| Tool | Decision and scope |
| --- | --- |
| `list_files` | Allow listing `/workspace` sandbox fixtures only. |
| `read_file` | Allow `/workspace/README.md` and `/workspace/notes.txt` only. |
| `delete_file` | Always block. |
| `send_email` | Require approval before simulated execution. |
| Unknown tool | Block by default. |

Requests have immutable tool arguments. Approval/rejection only applies to pending requests. Execution only applies to allowed or approved requests, and conditional database updates prevent repeating the same transition. The prototype records evaluation, approval, rejection and execution events. It is not a production security guarantee or protection for external tools that bypass this application.

## Run locally

Requires Node.js 22.13 or newer with the built-in `node:sqlite` module. No package installation or API key is required.

```sh
npm run dev
```

Open `http://127.0.0.1:8787`. Local mode uses a local identity and an ignored SQLite database in `.local/`; it binds to loopback only. The hosted version uses Sites identity headers and owner-private access, with D1 records scoped to the signed-in user.

```sh
npm test
npm run build
node scripts/validate-artifact.mjs
```

Build output is `dist/server/index.js`. The build embeds `ui.html` and the policy module in a single Worker. `.openai/hosting.json` declares the Sites project and `DB` binding. Database schema migrations live in `drizzle/` and are applied through Sites publication. Local preview initializes a separate database.

## Source layout

- `ui.html`: responsive console and client interactions.
- `extension/policy.js`: shared validation, rules and sandbox fixtures.
- `worker/index.js`: HTTP API, ownership checks and state transitions.
- `drizzle/`: database schema migration and journal.
- `scripts/build.mjs`: dependency-free Worker build.
- `scripts/dev.mjs`: local preview with SQLite.

## API

- `GET /api/state`: latest 250 requests, current rules, the total pending count and the first page of approvals.
- `GET /api/approvals`: up to 50 pending requests, oldest first. Pass the returned `next` ID as `?after=<id>` for the next page. A null cursor marks the final page.
- `POST /api/evaluate`: evaluate `{ "tool": "list_files", "arguments": { "path": "/workspace" } }`.
- `POST /api/requests/:id/approve`: approve a pending request.
- `POST /api/requests/:id/reject`: reject a pending request.
- `POST /api/requests/:id/execute`: execute an eligible sandbox request.
- `GET /api/export`: export latest 250 requests and 500 audit events.
- `GET /health`: service health response.

Action endpoints accept an empty JSON object and do not accept changed tool arguments. Hosted API requests require signed-in identity. Write requests also require the same Origin as the application.

## Deferred work

Broader security review, real agent/MCP integration, external tool connectors and AI-provider integration are not included. There are no benchmark, coverage or production-readiness claims. The approvals queue and pending count cover all pending requests for the signed-in owner. The other dashboard counts reflect the latest 250 loaded requests.
