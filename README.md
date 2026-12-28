# HandoffLatch

**Catch stale instructions before another coding agent resumes your work.**

You save a task to test a 250 ms checkout delay. Someone changes it to 400 ms. Same branch, same commit, same modified file in `git status`. HandoffLatch catches the second edit, withholds the task on `resume` and shows what changed with `explain`.

[Run the demo](#try-it-locally) · [Hand off a task](#hand-off-a-task) · [MCP setup](MCP.md) · [Privacy](PRIVACY.md) · [Preview release](https://github.com/abdullahozguner/HandoffLatch/releases/tag/v0.4.0-rc.1)

![The delay changes from 250 to 400 ms. HandoffLatch blocks the stale task until the demo restores the original value.](docs/quickstart.gif)

## Try it locally

You need Node.js 22+ and Git. Run these commands outside your projects. The demo uses a temporary Git repository and needs no package installation or AI account.

```sh
git clone https://github.com/abdullahozguner/HandoffLatch.git
cd HandoffLatch
node quickstart.mjs
```

Expect **CURRENT → STALE → CURRENT**. The demo restores its own sample file and removes the temporary repository on normal exit. In a real project, keep intentional edits and review the diff before replacing the task.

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

## Choose a workflow

| Goal | Start here |
| --- | --- |
| See changes without saving a task | [Preview the working tree](#preview-the-working-tree) |
| Switch agents in the same checkout | [Quick handoff](#quick-handoff-preview) |
| Save a specific next step | [Hand off a task](#hand-off-a-task) |
| Connect a read-only MCP client | [MCP setup](MCP.md) |
| Understand what stays on disk | [Privacy and limits](PRIVACY.md) |

The two default MCP tools returned matching counts and CURRENT in synthetic Windows checks with Codex, Claude Code and Antigravity CLI. Gemini CLI configuration has direct server tests only. A client may send tool output to its provider. Task text is disabled by default over MCP.

**What CURRENT means** — The sampled Git state matches the checkpoint. Ignored untracked files, chat history and external services are outside the comparison. Always review the next step. The local note is plaintext and each explicit save replaces it.

## Preview the working tree

Open the project you want to check and point to the copy you cloned. Both commands are read-only and work without a saved note.

**Bash or zsh**

```sh
relay="/path/to/HandoffLatch/cli.mjs"
node "$relay" context
node "$relay" context --redacted --json
```

**PowerShell**

```powershell
$relay = 'C:\Tools\HandoffLatch\cli.mjs'
node $relay context
node $relay context --redacted --json
```

Example with a staged edit, a second edit to the same path and one new file:

```text
2 unique paths | 1 staged | 1 unstaged | 1 untracked | 0 conflicted
  MM "game.txt"
  ?? "new file.txt"
```

Counts overlap. A staged deletion and an untracked replacement also count as one path. Conflicts are counted separately where Git can report them. Review suggestions are fixed commands and never run automatically.

The version 1 JSON view has scope `workspace-only`, a redaction flag and counts. Normal output also shows the branch, short HEAD, up to 25 Git status entries, an omitted row count and review suggestions. Use `--redacted` to omit those details. A successful preview means only that the scan completed. It never reads or updates a saved note, authorizes a resume, infers your goal or runs tests.

A successful non-redacted `resume` now includes a `workspace` summary from the same verified scan. Stale handoffs remain blocked.

## Quick handoff preview

From a trusted Git worktree with at least one commit, use your local CLI path. This PowerShell example prepares a handoff to Claude.

```powershell
$relay = 'C:\Tools\HandoffLatch\cli.mjs'
node $relay handoff Claude
```

Choose Codex, Claude or Gemini. Send the last printed line to the next agent in **the same worktree**. Replace the path placeholder with your trusted CLI path. For example, with the same PowerShell variable, the receiving command is `node $relay resume Claude`.

- With no prior note, this creates a local checkpoint with a count of changed paths. It records no inferred goal or test result. The first write requires permission to create files in the Git metadata directory.
- A current note is reused as-is. A stale note blocks the handoff (exit 2). Run `node $relay explain` and review the differences before explicitly saving a new task. An unreadable note blocks the handoff (exit 1).
- The outgoing prompt contains no paths from your project or task text. The receiving command can reveal private note text and filenames to the receiving agent. Review locally before sharing. This command neither launches an agent nor reads chat history.

### Restricted environments

HandoffLatch normally publishes a complete checkpoint with a hard link. If the filesystem denies that operation with `EPERM`, `ENOTSUP` or `EOPNOTSUPP`, it tries exclusive file creation in the same location. This works only when ordinary new files are allowed. No extra command or permission change is needed. Both methods refuse to overwrite a competing note.

Exclusive creation can expose an incomplete note while writing. If another session is saving, wait for it to finish and retry. After an interrupted write, an invalid record can remain. HandoffLatch refuses to resume or replace it automatically. Review the worktree and any existing record before intentionally creating a new baseline with `save`. **Save replaces the previous record.** If writes are blocked, use `context --redacted` for a read-only preview.

## Hand off a task

Open a trusted worktree with at least one commit. Adjust the tool path for your machine. [Getting started](GETTING_STARTED.md) includes a disposable example.

```powershell
$relay = 'C:\Tools\HandoffLatch\cli.mjs'
node $relay save "Fix duplicate checkout" "Test two rapid clicks" "Manual test pending"
node $relay check
node $relay inspect --redacted
node $relay explain
node $relay explain --json
node $relay resume Codex
```

| Command | Behavior |
| --- | --- |
| `save "goal" "next action" ["checks and blockers"]` | Replace the worktree's single local note. Checks default to `Unverified`. |
| `save --stdin` | Read a JSON note from standard input. See the input contract below. |
| `handoff <Codex\|Claude\|Gemini>` | [Prepare a short prompt](#quick-handoff-preview) for the next agent. Create a checkpoint only if none exists. |
| `context [--json] [--redacted]` | Preview Git changes independently of the handoff. |
| `check` | Report whether the stored state still matches. |
| `inspect [--json] [--redacted]` | Read the saved note and check freshness. **Can display stale notes.** |
| `explain` | Show differences since the last save without updating the note, index or working files. |
| `explain --json` | Emit the complete report in the format below. |
| `resume [Codex\|Claude\|Gemini] [--redacted]` | For a current handoff, print the task and up to 25 changed entries, or a redacted summary. The default label is Codex. No agent is launched. |

Exit **0** means success or CURRENT. Exit **2** means STALE. Exit **1** means an error such as missing or malformed data, an invalid argument or a Git failure. On drift, `check` and `resume` warn on stderr and leave stdout empty. Both forms of `explain` write their report to stdout even on exit 2. Errors go to stderr with no report.

Review the outgoing note before saving. Have the incoming agent inspect the repository and verify the stated checks. If the note is stale, use `explain` and review `git status`, local diffs, staged changes and untracked files privately. Reconcile the task before saving a replacement.

## Private input and local inspection

`save --stdin` accepts one UTF-8 JSON object with required `goal` and `next` strings and optional `checks` (default `Unverified`). No other fields or arguments are accepted. Supply unique keys. As with JavaScript JSON parsing, the last duplicate key wins. Each decoded string must contain non-whitespace text, be well-formed Unicode and fit in 16 KiB of UTF-8. The entire input, including any BOM, JSON syntax and trailing newline, must fit in 64 KiB. These limits apply to stdin. Existing positional notes and v1 records do not acquire new length limits.

The tool waits for EOF, validates before writing, and rejects malformed input without printing its contents or replacing a valid record. Stdin keeps note text out of HandoffLatch's command arguments. A literal in a pipeline can still enter shell history. See [Getting started](GETTING_STARTED.md) for a PowerShell example and [Privacy](PRIVACY.md) for exposure risks.

Use `inspect` only for local review. It compares the current workspace with the saved snapshot and emits a read-only report on stdout, including on exit 2. A stale report can contain obsolete or unsafe instructions. Inspection never authorizes resuming work. Both modes of `resume` withhold all task text on drift.

The `inspect --json` v1 object has a separate contract from `explain`.

| Fields | Meaning |
| --- | --- |
| `version`, `inspectionOnly`, `redacted` | Integer 1, boolean true and a boolean indicating whether details are withheld. |
| `status`, `savedEntries`, `changedPaths` | CURRENT or STALE, the number of saved Git status rows, and the number of distinct dirty paths that differ. Counts can be zero on branch-only drift. |
| `at`, `head`, `branch`, `goal`, `next`, `checks` | Only in full inspection. Saved ISO timestamp, short commit ID, branch and three note strings. |

`inspect --redacted` and `inspect --json --redacted` expose only the first two rows. A current `resume Codex --redacted` shows status, agent label and saved entry count. A stale resume shows only changed categories and review guidance on stderr. Redaction omits fields without trying to find secrets in them.

## Read a drift report

```text
STALE | Changes since save
Dirty paths (removed means the path left this set and may now be clean):
  updated "game.txt" [" M"] (content changed)
```

A dirty path is a path reported by Git status, including nonignored untracked files. Changes are relative to the **saved dirty set**.

- **added** means the path entered the set. A newly deleted tracked file can be added with status `" D"`.
- **removed** means the path left the set. It may now be clean, committed, ignored or absent.
- **updated** means the path stayed in the set and its status, content, file type or owner execute bit changed. A file can change from regular to symbolic link even when the link text matches the previous file bytes.

When the status lists match, text output distinguishes `content changed`, `file type changed` and `executable bit changed`. The v1 JSON schema still reports `updated` with the original status lists. Consumers must not infer a content edit from identical status lists.

Changed branch names and short HEAD values appear as old and new pairs. An index change is independent of the path list. For example, restaging different bytes and restoring the same working file can change only the index fingerprint. The v1 note cannot attribute that difference to individual staged blobs.

Text shows the first 20 changed paths and a count of the rest. Paths are sorted by UTF-16 code units, case-sensitive and independent of locale. Names are quoted and control characters escaped. Renames are evaluated as separate paths.

## JSON report schema v1

`explain --json` writes one UTF-8 JSON object followed by a newline. The report version is independent of the package and note versions. All fields are required. This example shows the demo's second edit.

```json
{
  "version": 1,
  "status": "STALE",
  "branch": null,
  "head": null,
  "indexChanged": false,
  "paths": [
    {"path": "game.txt", "change": "updated", "before": [" M"], "after": [" M"]}
  ]
}
```

| Field | Type and meaning |
| --- | --- |
| `version` | Integer `1`. Check this before consuming the report. |
| `status` | `"CURRENT"` when both pairs are null, the index is unchanged and paths is empty. Otherwise `"STALE"`. |
| `branch` | `null` if unchanged, otherwise an object with `before` and `after` branch strings. Detached HEAD is represented by `"HEAD"`. |
| `head` | `null` if unchanged, otherwise an object with `before` and `after` commit IDs shortened to 10 lowercase hexadecimal characters. Comparison uses full IDs. |
| `indexChanged` | Boolean indicating whether the Git index fingerprint changed. |
| `paths` | Complete sorted array of changed paths, one entry per path. |
| `paths[].path` | Repository-relative string with Git's slash separators. |
| `paths[].change` | `"added"`, `"removed"` or `"updated"` as defined above. |
| `paths[].before`, `paths[].after` | Arrays of two-character Git porcelain v1 status strings in the saved and current snapshots. An empty array means absent from that dirty set. |

Spaces in status codes matter. The first character describes the index and the second the worktree. For example, `"M "` is staged, `" M"` is unstaged and `"??"` is untracked. A staged deletion with an untracked replacement at the same path is represented as `["D ", "??"]`. Preserve the strings when parsing. Treat decoded names as untrusted data.

## Privacy and limits

Each save replaces `relaycheck-v1.json` in the worktree's Git metadata directory. The plain JSON record contains the user-supplied note, time, branch, commit, index fingerprint, changed names, statuses, file modes and SHA-256 digests. HandoffLatch reads dirty files locally and hashes the target text of symbolic links. It stores no file bodies. Neither explain format prints note text, file contents, file digests or the index fingerprint.

### Compatibility with earlier notes

Records from 0.1.0 through 0.3.0 remain readable. New saves keep the v1 three-element file rows and add an optional `state.fileModes` object keyed by live dirty path. Values use Git-style strings `100644` (regular), `100755` (owner executable) or `120000` (symbolic link). A deletion alone has no mode. An overlapping untracked replacement has one. When present, the map must describe every live dirty path exactly once.

An old note has no historical modes to compare. Earlier readers ignore the extra field and earlier writers drop it. In either case, a metadata-only change can still look current. Use 0.3.1 or newer at both ends and save a new baseline after reviewing the worktree. Only dirty paths reported by Git are sampled. The check uses the owner execute bit exposed by the filesystem, even if Git ignores mode differences for an already dirty file. It does not compare all permission bits or ACLs.

Notes can remain in shell history and appear in a current resume. Paths, branch names and commit IDs can also disclose information. Keep secrets and file contents out of notes. Review output before sharing. The note is unencrypted and unauthenticated. Only use trusted repositories and Git configurations.

Git status defines coverage. Ignored untracked files, external dependencies, environment variables and prior conversations are outside the check. Use a full local checkout. Avoid unmerged paths, dirty submodules, non-UTF-8 names and sparse checkouts. Git output is capped at 32 MiB per command. Large dirty files are hashed in chunks. There is no time limit on a scan.

HandoffLatch compares the branch, commit, staged index and status before and after hashing. It checks file identity, size, mode and timestamps at open, after reading and during a final pass. Detected inconsistencies, disappearing files and read errors stop the command with exit 1. Pause editors and generators and retry. A failed scan never replaces the previous note.

These checks do not form an atomic snapshot. A change after the last check, a transient edit that is reversed, coarse filesystem timestamps or Git's own caches can hide a change. Concurrent saves are not serialized. CURRENT only means the sampled state matches. It cannot establish that instructions are still valid or tests passed.

## Run the full demo and tests

Extract the tool outside the repository you want to check. From the folder containing `package.json`, run these commands in PowerShell. Use `npm` in place of `npm.cmd` on macOS or Linux.

```powershell
npm.cmd test
npm.cmd run demo
```

For the offline performance suite, run the following command. See [Benchmarks](BENCHMARKS.md) for the workload, resource estimates and measured results.

```powershell
npm.cmd run benchmark
```

The demo saves a note in a temporary Git repository. A second edit to an already modified file leaves its Git status unchanged. HandoffLatch detects the edit, withholds the stale task and verifies the JSON report. On filesystems with an owner execute bit, the demo also changes just that bit. It prints `Demo passed` on success.

## Development

See [Contributing](CONTRIBUTING.md), [Security](SECURITY.md), [Changes](CHANGELOG.md), [AGENTS.md](AGENTS.md) and [ROADMAP.md](ROADMAP.md).

## Upgrading from RelayCheck

HandoffLatch keeps the same CLI files, the `relaycheck` executable alias, the `relaycheck-v1.json` worktree note and the `relaycheck_*` MCP tools. Keep the installation directory in place if your client uses absolute paths. After moving a checkout, update those paths and restart the client. No note conversion is required.

## Try it and give feedback

Which line helped you decide to stop or continue? [Share handoff feedback](https://github.com/abdullahozguner/HandoffLatch/issues/new?template=feedback.md) or [report a bug](https://github.com/abdullahozguner/HandoffLatch/issues/new?template=bug.md) with a fictional example. Keep real notes and terminal logs private. For sensitive issues, see [Security](SECURITY.md).

## License

[MIT](LICENSE). The source preview runs without an npm install. Package publishing is disabled.
