# AgentGuard interview walkthrough

## 30-second pitch

AgentGuard is a JavaScript policy gate for submitted AI agent tool requests. A shared rules module decides whether to allow, block, or queue a request for human approval. The Worker persists decisions and audit events and simulates permitted actions against fixtures. A Chrome/Edge extension runs the same policy locally on JSON entered or selected by the user.

## Three-minute demo

Use Node.js 22.13 or newer. Run `npm run dev` and open `http://127.0.0.1:8787`. The local console uses SQLite and requires no account or API key.

| What to do | What to show |
| --- | --- |
| In **Policy lab**, submit `{"tool":"list_files","arguments":{"path":"/workspace"}}` and execute it. | `ALLOW → READY → EXECUTED`. The result contains the README and notes fixtures. |
| Evaluate the **Protected file** sample. | `BLOCK → BLOCKED`. The stored arguments show `[restricted path]`. |
| Evaluate the **Email approval** sample. Open **Approvals**, approve it, then execute it separately. | `REQUIRE_APPROVAL → PENDING_APPROVAL → APPROVED → EXECUTED`. The result says no email was sent. |
| Open **Audit log** and export JSON. Find the email request by ID. | One `EVALUATED`, one `APPROVE`, and one `EXECUTE` event. The recipient, subject, and body are stored as `[redacted]`. |

The [browser extension](../README.md#install-the-browser-extension) is an offline fallback. It evaluates requests explicitly submitted through its popup or selection menu and keeps separate history in the browser profile.

## Design decisions you can point to

| Interview question | Answer and code |
| --- | --- |
| Why use deterministic rules? | Explicit rules make tool decisions explainable and reproducible. Unknown tools default to block. The [shared policy](../extension/policy.js) validates arguments and defines fixtures for both entry points. |
| What prevents approval from changing the request? | The [Worker](../worker/index.js) accepts only an empty object for approval, rejection, and execution, then loads the saved record by request ID and owner. Approval changes state. Execution is a separate action. |
| What happens when two requests try to approve at once? | The Worker updates only a record that still matches the observed status. It batches the update with an audit insert tied to a unique transition ID. The losing caller gets HTTP 409. [Tests](../test/worker.test.mjs) cover competing approvals and executions. |
| What happens if audit storage fails? | The local SQLite adapter rolls back the batch. Tests force audit inserts to fail and confirm that an evaluation leaves no new record and a failed approval leaves the request pending. The hosted Worker uses D1 batches. |
| Can older approvals disappear from view? | Approval pagination is independent of the latest 250 activity records. It orders by creation time and ID, and the cursor still works after its row leaves the pending queue. The test uses 52 pending items and 250 newer requests. |
| What would change for real connectors? | Enforce policy at the agent's actual tool boundary. Add a secure way to hold approved payloads, use connector-level idempotency, and record real execution outcomes. The current email payload is redacted for a fixture-only flow. |

## Verification

Run `npm test`, `npm run build`, and `node scripts/validate-artifact.mjs`. At [9b8ca4e](https://github.com/Abhiabhishek57/Agent-Guard/commit/9b8ca4ef497a8098656277ee4eccc89c275b774b), all four Worker tests passed on Node.js 25.9.0 and the built artifact loaded as ESM with a callable `default.fetch`. An in-process check of the built Worker with SQLite also confirmed the embedded page, health endpoint, three policy outcomes, approval and execution, redaction, and audit export.

Verification used local SQLite. The private deployment and browser extension runtime were outside this verification run.

## Resume wording

Use these bullets where they match your contribution.

- Built a JavaScript policy gate for AI agent tool requests with deterministic allow, block, and human-approval decisions.
- Implemented a Cloudflare Worker workflow with owner-scoped D1 records, conditional state transitions, sandbox execution, and redacted audit export.
- Shared the policy module with an offline Chrome/Edge extension and verified the Worker using four integration tests with SQLite.

Base personal ownership claims on the code you changed and behavior you verified. Describe AI-assisted implementation accurately if asked. The current repository implements fixture-based file actions and simulated email. Its scope covers requests submitted to AgentGuard. Earlier Python, OpenAI API, Supabase, and MCP designs are outside the current implementation.
