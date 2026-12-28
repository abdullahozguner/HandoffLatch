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

## Continuous integration

[GitHub Actions](https://github.com/abdullahozguner/HandoffLatch/actions/workflows/ci.yml) runs on pushes and pull requests to `main` and on published releases. Each job runs the tests and demo on Ubuntu, Windows or macOS with Node.js 22 or 24, then packs and installs a local archive offline in an empty directory and checks the CLI launcher. On pushes and published releases, the Node.js 24 jobs run the demo via npx and install the GitHub archive into a temporary prefix. Pull requests use the offline package only.

The workflow has read-only repository access. It does not publish packages or use external AI accounts. Report platform-specific skips and investigate new ones. Keep credentials and personal projects out of test fixtures.
