# BAZIS MCP

This project connects Codex to BAZIS-Mebelshchik through MCP stdio and an authenticated loopback bridge running inside the native script editor. The first milestone targets BAZIS 2026.12.3, Script API 9, and embedded Node.js 22.14.0. Keep bridge JavaScript self-contained.

- Use the official BAZIS scripting API and verify behavior against API 9. Use the vendor references and evidence in [engineering notes](docs/engineering.md).
- Keep the bridge read-only. Expose a fixed operation set. Resolve currentFileData.model inside each synchronous request and keep native wrappers request-scoped. Treat it as the script-owning document, not the currently visible GUI tab. Stop and restart the bridge on the intended saved scratch document before switching inspection targets.
- Require the structural modelContext on every tree, panel and UID request. It is not a native document identity or authorization for mutation.
- Validate native numerical data before serialization, and validate operation-specific response contracts at the client. Never infer missing geometry or treat null as zero. Preserve native coordinate frames and explicit readIssues; structural identity failures and malformed numbers must fail closed.
- Never access licensing data, publish customer information, or modify original customer models. Keep production fixtures and diagnostic outputs outside Git. The remote is the existing private repository; never create another remote or publish customer data. Commit only approved source and synthetic fixtures.
- Never persist authentication tokens in source, Codex configuration, output, or logs. Keep HTTP on IPv4 loopback and enforce version, authentication, and limits.
- Follow [mutation design](docs/mutation-design.md). Mutation requires explicit local operator authorization, verified scratch context, a dedicated output directory, traversal and overwrite protection, and no automatic retries. Native history commits are not disk saves. Keep production mutation endpoints disabled until compound asynchronous creation and rollback are verified.
- Automated tests use OS-assigned loopback ports and synthetic tokens; never route automated test traffic to the actual BAZIS bridge. Report mock and native results accurately. The user performs BAZIS GUI operations unless explicitly authorizing them.
- Use [native acceptance](docs/native-acceptance.md) and [observed results](docs/native-results.md) to distinguish supported single-document reads from pending lifecycle and mutation safety checks.
