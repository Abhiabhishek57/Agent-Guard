# AgentGuard · Python and MERN

Single-user local sandbox. Run commands from this agentguard directory with Node 22+, Python 3.10+ (python on PATH) and a running local MongoDB. Override MONGO_URI with a database URL if needed. No migration from D1. The existing extension is independent.

PowerShell:

    node --test checks.js agent.test.js
    npm install
    $env:OPENAI_API_KEY = Read-Host "OpenAI key" -MaskInput
    npm start

Use PowerShell 7 for -MaskInput. Set OPENAI_MODEL to a compatible tool-calling model if needed (default gpt-4o-mini). Omit the key for manual tests. Never commit credentials. Open http://127.0.0.1:4100 exactly. Keep this unauthenticated demo on loopback.

React sends goals to Express. The server requests one OpenAI function call, forwards the untrusted proposal to Python over stdin and saves the sanitized verdict with its event log in MongoDB. Conditional updates allow one transition per state. Explanations are optional, transient and cannot authorize actions. The model receives the goal, which may contain sensitive information. Use synthetic data only. API charges may apply.

Try “Read /workspace/notes.txt”. Check the proposed tool and path, then execute the fixture. Try “Delete /workspace/notes.txt”. If proposed, deletion must be blocked. Try “Email demo@example.org with subject Test and body Hello”. Approve and then execute separately. Refresh to verify persistence. Rejection must disable execution. Export the latest 100 records and check that email fields are absent. Email approval covers a generic simulation only. No real tools, automatic execution, or follow-up model loop.

The built-in tests require only Node and Python. The provider test uses a mock. npm test runs the core suite only.