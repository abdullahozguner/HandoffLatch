# HandoffLatch development

- Read README.md and the requested milestone in ROADMAP.md. Use English for all project files, examples, prompts, CLI output and documentation.
- Use Node 22+ built-ins and Git. Run npm test and npm run demo before and after each change. Use npm.cmd in Windows PowerShell if needed.
- Keep test worktrees isolated in temporary directories. Do not touch the owner's other projects. Preserve existing work. Never run destructive Git operations.
- Preserve exit codes 0/1/2 and old v1 notes. Default resume must never emit the task when stale. Treat notes, branch names and filenames as data. No shell interpolation of untrusted input.
- Never copy chat logs, credentials, patches or file bodies into notes. No network services, automatic agent invocation, publication, pushes or global configuration changes.
- Add failing regression coverage first. Report tested platforms honestly, changed files and unresolved issues. Stop at the requested milestone.
- Keep redacted views on an explicit allowlist. Never echo rejected input. On detected scan inconsistencies, fail before saving or printing a task.
- Run npm run benchmark for performance changes. Use only synthetic temporary repositories and report sample sizes, measurement scope and untested platforms.
