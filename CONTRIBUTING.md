# Contributing to HandoffLatch

Use a trusted copy of the repository with Node.js 22+ and Git. Keep it separate from your real projects. Run the commands below from the source root. PowerShell users can substitute `npm.cmd` for `npm`.

```sh
node --version
git --version
node quickstart.mjs
npm test
npm run demo
```

There is no dependency installation step. Use a normal shell outside Git hooks. Tests create disposable repositories. The CLI may return 2 for an expected stale checkpoint inside a passing demo.

## Propose a change

1. Describe the problem with a minimal synthetic example. For sensitive reports, follow [SECURITY.md](SECURITY.md).
2. Add a test that demonstrates the problem before changing the implementation. Use the temporary fixtures and register cleanup.
3. Preserve v1 note compatibility, exit codes and the empty standard output of a stale resume. Keep all examples and messages in English.
4. Rerun the commands above. For performance changes, run `npm run benchmark` and describe the workload and machine.
5. Open a focused pull request with the affected commands, expected behavior, actual results, platform, skipped tests and remaining uncertainty. Never attach real notes, environment dumps or terminal histories.

## Proposed CI matrix

This is a proposal. No workflow is enabled by this document.

| Runner | Node.js | Required commands |
| --- | --- | --- |
| Ubuntu | 22, 24 | All five commands above |
| Windows | 22, 24 | All five commands above |

Use four independent jobs on pull requests with read-only repository access, no secrets, no package publishing and a ten-minute timeout. Pin checkout and Node setup actions to reviewed commits before activation. Report skips separately and investigate new ones. Require a successful Linux run with real symlink and executable-bit coverage. Keep interactive client sign-in, model calls, volunteer sessions and benchmarks out of CI.
