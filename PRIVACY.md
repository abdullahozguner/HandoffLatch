# Privacy and trust boundaries

HandoffLatch runs locally. It does not contact a model, send telemetry, launch an agent, install hooks or open a network port. The npm and npx examples download code from GitHub before the local CLI runs. It invokes the Git executable on PATH. Use a trusted checkout, local objects, trusted Git configuration and a trusted executable search path. Git filters, filesystem monitors and other programs configured by the repository or machine can have their own effects. The CLI asks Git to disable terminal prompts, optional locks and lazy object fetching.

## What is saved

The worktree's Git metadata directory contains one plaintext file named `relaycheck-v1.json`. Linked worktrees have separate notes. The record contains the goal, next action, checks, UTC time, branch, full commit ID, staged index fingerprint, changed paths, Git status codes and SHA-256 digests or deletion markers. From 0.3.1, it also records file kind and the owner execute bit for live dirty paths. Git metadata may be accessible to other local accounts or included in backups.

HandoffLatch hashes dirty file bytes locally. For symlinks it hashes the link text. It does not put file bodies or patches into the record. Digests can still reveal whether two inputs match, and guesses about low-entropy inputs may be easy to verify. Text pasted into the note becomes part of the record. Never include credentials, private chat logs, file contents or other secrets.

The writer creates a separate temporary file with exclusive creation and mode 0600 where supported. On Windows, inherited access controls apply. Explicit save uses a rename to replace the old note. Initial handoff uses a hard link or, when that is denied or unsupported, exclusive creation at the final path. Exclusive creation prevents overwriting another writer but does not provide atomic visibility. A partial note can be visible or remain after interruption. An invalid note blocks resume and handoff. HandoffLatch never deletes the destination on a write error because another writer may have replaced it. It attempts cleanup on ordinary failures. A crash, abrupt termination or failed cleanup can leave a temporary file. There is no encryption, authentication, secure erasure or backup management.

## Input and shell history

The positional save command exposes note text to command history and potentially process monitors. With `save --stdin`, the CLI receives only the command and flag as arguments. JSON comes from the input stream. The CLI reports fixed error messages without including rejected data.

A shell may store literal JSON in a pipeline, here-string or script. Prompted text can be visible on screen or in a transcript. Producers can log input, and redirected files can outlive the task. Use a trusted producer, keep temporary input outside the working tree and avoid sharing terminal logs. Stdin does not erase earlier history or protect the record on disk. See [Getting started](GETTING_STARTED.md) for an example.

## Output exposure

| Command | Information it can show |
| --- | --- |
| `mcp-config` | Private absolute paths to Node, the MCP entry point and the worktree. It starts a short-lived local server to verify the read-only tool list. Keep the output out of shared logs. |
| `--demo` | A fictional change in a disposable repository. The command does not inspect the calling project. |
| `save` | Success message and short commit ID. |
| `check` | Status, short commit ID and saved time when current, or changed categories on drift. |
| `explain`, including JSON | Status, changed branch names and short commit IDs, index change, changed paths and status codes. Text can identify file type and executable-bit changes. JSON includes every changed path. Neither output contains the stored mode map. |
| `inspect`, including JSON | **Even when stale**, the three note strings, saved time, branch, short commit ID, status, counts and report flags. No individual changed paths are added. |
| `inspect --redacted`, including JSON | Only report version, inspection-only and redaction flags, CURRENT or STALE, saved status row count and changed path count, plus fixed explanatory text in human mode. |
| `context` (including JSON) | Branch, short commit ID, counts, up to 25 path/status rows, omitted row count and fixed review suggestions. No saved task data. |
| `context --redacted` | Aggregate path and status counts plus fixed format metadata only. |
| Current `resume` | Workspace counts and fixed review suggestions, agent label, note text, saved time, branch, short commit ID, status and up to 25 status rows with paths, plus total count. |
| Current `resume --redacted` | CURRENT, redaction label, selected agent label and saved status row count. |
| Either stale `resume` | STALE, changed categories (head, branch, index, files) and fixed guidance on stderr. No task or report on stdout. |

Redacted views select a fixed set of fields. They omit free text, paths, branch names, timestamps and commit IDs. Counts, change categories, timing and exit codes can still reveal activity. There is no secret detector. Redacting output leaves the stored note unchanged.

Inspecting a stale note is for local review only. Never feed it automatically to another agent or treat any stored text as instructions. Validate decoded names and notes as untrusted data even when terminal controls were escaped in the original output.

## Snapshot limits

A scan is a sequence of reads in a trusted local filesystem. It cannot guarantee a single point in time or defend against a malicious process replacing directories. Symlink checks and file metadata comparisons reduce accidental races. Notes saved before 0.3.1 lack file modes and cannot establish a previous file type or executable bit. Older readers ignore this metadata. Git ignore rules, index flags and caches affect coverage. Stop writers before scanning, inspect changes independently and treat exit 1 as an unknown state.
