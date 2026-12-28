# Changelog

## 0.4.1 · 2026-12-28

- Start each handoff prompt with the installed resume command. Retain a trusted source path fallback and stop on stale tasks or errors.
- Limit the npm package to the documented files and include repository metadata.

## 0.4.0 · 2026-12-28

- Run the isolated second-edit demo with `handofflatch --demo`. Help shows installed commands, and `--version` reads the package version.
- Use `handofflatch mcp-config` to probe the local MCP server and print its read-only configuration for the current Git worktree. Claude Code and Codex examples are in [MCP.md](MCP.md).
- Keep the existing v1 note format, `relaycheck` alias, MCP tool names and stale-task protections. The MCP server now reports the package version.

## 0.4.0-rc.1 — HandoffLatch preview

- Rename RelayCheck to HandoffLatch and include the MIT license. Keep the old command alias, note path, MCP names and pilot JSON labels.
- Preview the worktree, hand off a checkpoint and connect read-only MCP clients. Task text stays off by default over MCP.
- Run `node quickstart.mjs` to try a second edit and recovery in a temporary Git repository.

## 0.3.1 — Dirty file metadata

- Detect an owner execute-bit change on an already modified tracked file, even when the Git status and bytes stay the same.
- Detect an untracked regular file changing to a symbolic link with identical target text, and the reverse.
- Distinguish metadata changes in text explanations while keeping the explain JSON v1 fields, exit codes, redaction and stale resume guard unchanged.
- Store an optional validated file mode map alongside the original v1 file rows. Earlier notes still load without mode checks. Use a fresh save and an updated reader to enable both checks.

## 0.3.0 — Reliable local pilot

### Added

- `save --stdin` accepts bounded UTF-8 JSON with validated note fields and fixed error messages.
- `inspect` and `inspect --json` show the saved handoff and current freshness for explicit local review, including stale records.
- `inspect --redacted` and `resume [agent] --redacted` omit free text and identifying metadata.
- An offline benchmark suite covers clean and dirty repositories, ignored generated trees and modified binary assets.

### Fixed

- A tag matching the branch name no longer changes the branch reported by a new snapshot. An older note that stored Git's disambiguated branch spelling may conservatively report drift on the first comparison.
- The scanner checks Git state twice and verifies file identity and metadata. Detected changes during a scan stop the operation with exit 1.
- Windows Node 22 can omit the device number in a path lookup. The scanner handles this case when opening a file and still checks its file ID and descriptor metadata.
- Ordinary temporary write failures trigger cleanup, and Git output overflow has an explicit diagnostic.
- A reusable hashing buffer reduces per-file overhead while preserving full SHA-256 coverage.

### Compatibility

The v1 record and explain report schemas remain unchanged. Existing positional save syntax is supported, with `--stdin` reserved as the first save argument. Exit codes remain 0, 1 and 2. Full inspection is an explicit exception to stale task withholding. Both forms of resume still refuse stale tasks.

## 0.2.0 — Explain drift

Added read-only text and JSON drift reports, deterministic path ordering, overlapping Git status handling, control escaping and stronger v1 validation.

## 0.1.0 — Local prototype

Introduced worktree-local save, check and resume with a v1 handoff file.
