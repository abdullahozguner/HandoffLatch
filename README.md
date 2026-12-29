<p align="center">
  <img src="docs/logo.svg" width="76" height="76" alt="">
</p>
<h1 align="center">HandoffLatch</h1>
<p align="center"><strong>Catch stale instructions before another coding agent resumes your work.</strong></p>

<p align="center">
  <a href="https://github.com/abdullahozguner/HandoffLatch/actions/workflows/ci.yml"><img src="https://github.com/abdullahozguner/HandoffLatch/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI on main"></a>
  <a href="https://github.com/abdullahozguner/HandoffLatch/releases/tag/v0.4.1"><img src="https://img.shields.io/badge/release-v0.4.1-087f72" alt="Release v0.4.1"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/Node.js-22%2B-37465c" alt="Node.js 22 or newer"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-37465c" alt="MIT license"></a>
</p>

<p align="center">
  <a href="#try-it-locally">Try the demo</a> · <a href="#install">Install</a> · <a href="#hand-off-a-task">Hand off a task</a> · <a href="MCP.md">MCP setup</a> · <a href="docs/README.md">Reference</a>
</p>

You save a task to test a **250 ms** checkout delay. Someone changes it to **400 ms**. The branch, commit and `git status` look identical. HandoffLatch compares your working tree with the saved checkpoint and blocks `resume` when they differ.

<p align="center">
  <img src="docs/quickstart.gif" width="680" alt="A second edit changes CURRENT to STALE. Restoring the original value makes the task available again.">
</p>

## Try it locally

The CLI works without an agent or API key. You can [connect Codex or Claude Code](#connect-an-agent) later.

With **Node.js 22+, npm and Git**, run this from a trusted folder. It downloads the tagged source from GitHub to the npm cache and runs the demo without a global install. Use `npx.cmd` in Windows PowerShell if needed.

```sh
npx --ignore-scripts https://github.com/abdullahozguner/HandoffLatch/archive/refs/tags/v0.4.1.tar.gz --demo
```

Expect **CURRENT → STALE → CURRENT**. The demo edits and restores a sample file in a temporary repository, then cleans up on normal exit.

<details>
<summary>Read the terminal output</summary>

```text
1. Saved a task at 250 ms. Git shows " M game.txt".
   CURRENT | The next session can read the task.
2. Changed 250 to 400 ms. Git still shows " M game.txt".
   STALE | Task withheld (exit 2).
  updated "game.txt" [" M"] (content changed)
3. Restored 250 ms in the demo repository.
   CURRENT | The original task is available again.
```

</details>

<details>
<summary>Run from a source checkout without npm</summary>

```sh
git clone --branch v0.4.1 --depth 1 https://github.com/abdullahozguner/HandoffLatch.git
cd HandoffLatch
node quickstart.mjs
```

After cloning, this example works offline. If you already have the repository, run just the last command from its root.

</details>

### Try it in your repository

From a trusted Git worktree, get a **read-only summary** without saving or replacing a task. The redacted view hides file paths and branch names.

```sh
npx --ignore-scripts https://github.com/abdullahozguner/HandoffLatch/archive/refs/tags/v0.4.1.tar.gz context --redacted
```

## Install

For regular use, install the [tagged release](https://github.com/abdullahozguner/HandoffLatch/releases/tag/v0.4.1) directly from GitHub. This adds the `handofflatch` command to your global npm tools. It also installs the legacy `relaycheck` alias. On Windows, use `npm.cmd` if PowerShell blocks npm scripts.

```sh
npm install -g --ignore-scripts https://github.com/abdullahozguner/HandoffLatch/archive/refs/tags/v0.4.1.tar.gz
```

Check the installation with `handofflatch --version` (expected `0.4.1`). To remove it, run `npm uninstall -g handofflatch`. To skip global installation, substitute `node "/path/to/HandoffLatch/cli.mjs"` for `handofflatch` in the examples below.

## Hand off a task

In a trusted Git worktree with at least one commit, preview the changes before saving. **Each save replaces the local note in plaintext.** Keep secrets out of it. Positional arguments can appear in your shell history.

```sh
handofflatch context --redacted
handofflatch save "Fix duplicate checkout" "Test two rapid clicks"
```

In the next session, from **the same worktree**, run the following command. Replace `Codex` with `Claude` or `Gemini` if you prefer. The label does not launch a client.

```sh
handofflatch resume Codex
```

| Result | What happens | What to do |
| --- | --- | --- |
| `CURRENT` · 0 | The sampled state matches. The task is printed. | Review the instructions before acting. |
| `STALE` · 2 | The task stays hidden. | Run `handofflatch explain`, review the diff and keep intentional edits. Save a revised task when ready. |
| Error · 1 | The note or scan could not be verified. | Check the working directory, note and permissions before retrying. |

For a copyable prompt, run `handofflatch handoff Claude`. It reuses a current note or creates a review-only checkpoint if none exists. A stale note blocks the prompt. [See how quick handoff works](docs/README.md#quick-handoff-preview).

## Connect an agent

For [Claude Code](MCP.md#claude-code), run `handofflatch mcp-config` in your trusted Git project. It verifies the local server and prints configuration containing private absolute paths. Keep that output local. The [Codex setup](MCP.md#try-with-codex-in-an-isolated-configuration) also works with the installed CLI.

The [read-only MCP server](MCP.md) exposes `relaycheck_context` and `relaycheck_status` by default. Codex, Claude Code and Antigravity CLI returned matching results in a synthetic Windows test. Gemini CLI configuration has server-side tests only.

Notes stay in plaintext in the worktree’s Git metadata. MCP hides task text by default, but a client may send tool output to its provider. Ignored untracked files, chats and external services are outside the comparison. [Read the privacy limits](PRIVACY.md).

## Go deeper

- [Hands-on example](GETTING_STARTED.md) · [Quick handoff](docs/README.md#quick-handoff-preview) · [All commands](docs/README.md#hand-off-a-task)
- [Private input](docs/README.md#private-input-and-local-inspection) · [Drift reports](docs/README.md#read-a-drift-report) · [JSON schema](docs/README.md#json-report-schema-v1)
- [Upgrading from RelayCheck](docs/README.md#upgrading-from-relaycheck) · [Benchmarks](BENCHMARKS.md) · [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT license](LICENSE)

## Try it and give feedback

Which line helped you decide to stop or continue? [Share handoff feedback](https://github.com/abdullahozguner/HandoffLatch/issues/new?template=feedback.md) or [report a bug](https://github.com/abdullahozguner/HandoffLatch/issues/new?template=bug.md) with a fictional example. Keep real notes and terminal logs private. For sensitive issues, see [Security](SECURITY.md).
