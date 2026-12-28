# Reporting security concerns

If a stale task is disclosed, a redacted view leaks data or a command writes outside its expected location, stop using the affected workflow. Keep any evidence private.

Use GitHub's **Report a vulnerability** option if it is available on the repository's Security tab. Otherwise use an existing private channel with the maintainer to request a secure contact method. If neither is available, wait for a private channel. Do not post sensitive details in an issue or pull request.

Include the affected revision, operating system, Node and Git versions, expected behavior and a minimal reproduction using invented data. Omit credentials, real paths, task text and full logs.

## Before your first handoff

- Use a trusted checkout and Git configuration. Keep secrets out of notes. Local checkpoints are plaintext.
- Review the generated MCP command and exact directory before granting trust. Do not approve a shared parent directory.
- Leave task access disabled unless the connected provider may receive the task. Other tools in the same client have their own permissions.
- If a scan fails or returns STALE, inspect your changes locally before saving again. A new save replaces the existing checkpoint.

See [Privacy](PRIVACY.md) for the data model and limits. This project has no guaranteed response time or supported release window.
