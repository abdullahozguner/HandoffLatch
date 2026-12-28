# Milestones

## M1 • Explain drift (0.2.0)

Implemented in 0.2.0. The report schema remains at version 1.

Add a read-only "explain" command. Show old and new branch and short HEAD for changed fields, index change, added/removed/updated entries relative to the saved set of dirty paths. A removed entry may now be clean. Label this clearly. Detect a second edit with identical Git status. Never print hashes of file content, notes or file bodies. Escape control characters. Sort paths deterministically and cap text output at 20 with an overflow count. Provide explain --json with a documented versioned schema and the full list. Use existing exit codes, including 2 for drift. Reject invalid flags and malformed records. Keep v1 compatibility. Test fresh, branch, commit, stage, deletion, untracked, unusual filenames, overlap, overflow, malformed records, confidentiality and read-only behavior. Update the demo and docs.

## M2 • Reliable local pilot (0.3.0)

Implemented in 0.3.0. The CLI accepts bounded JSON on stdin, supports explicit local inspection and redacted views, and fails closed on detected snapshot inconsistencies. See [Privacy](PRIVACY.md) for the limits of stdin and redaction and [Benchmarks](BENCHMARKS.md) for the 0.3.0 offline suite and its validation scope.

Version 0.3.1 addresses two false CURRENT results from independent Linux review. It tracks file type and owner execute-bit changes on dirty paths. Independent Linux review passed all 47 tests and the demo. PR #1 is merged.

## M3 • Validate demand

Run five voluntary handoffs with real developers. Compare plain Markdown with HandoffLatch on the same task and a deliberate second edit. Record time to resume, stale edits caught, false alarms and confusing output. Collect no project data. Prioritize the most common complaint. Review competing tools, name availability, licensing, package contents and privacy before asking for release approval.

### Local pilot protocol

From the repository root run `node pilot.mjs 1` in an interactive terminal with Node 22+ and Git. Use a distinct session number from 1 to 5 for each volunteer. Participation is optional. Type q at a prompt to leave. Each round uses an isolated temporary repository. No network, telemetry, registration or personal project is required.

### Windows terminal compatibility

To cancel at any prompt, type `q` and press Enter. The embedded Codex terminal on Windows can hang on Ctrl+C with Node 22.16.0 and 24.22.1. Use `q` there from the start. If a session is already stuck, stop that pilot process and discard the incomplete session. For Ctrl+C support, run the pilot in Windows Terminal (tested with automated key events on 1.25.3551.0). The cause remains under investigation. This limitation applies to the interactive pilot.

### Protocol 2

The JSON method and preference values retain the original RelayCheck label for compatibility.

Use the printed saved and current values for game.txt to choose resume (r) or stop and review (s). Both methods show the same comparison. The HandoffLatch arm also runs the actual resume command. The first method alternates by session, tasks rotate, and each round independently draws whether a second edit occurs. A particular session may have no examples of a given condition. Report misses per changed round and false stops per unchanged round. Mark a missing denominator as unavailable.

The pilot prepares each round and removes its temporary repository before prompting. A forced kill during setup can still leave a temporary repository. The pilot never sweeps other temporary directories. Exit 0 indicates completion, 130 cancellation (q, EOF or handled interrupt), and 1 an error. These codes apply only to the pilot. For the final preference choose m (Markdown), c (HandoffLatch) or u (unsure).

Share only the optional JSON line. Accept only pilot version 2 with four distinct tasks, two per method and a valid decision for each. Results stay in the terminal. Do not collect terminal logs or identifying details. Each row reports invalid decision retries separately. The ms field measures time from the latest decision prompt to a valid answer and excludes preparation and command latency. Compare medians for correct first attempts only. Never pool these times with protocol 1. Review preferences and confusion before choosing features. Five sessions provide qualitative feedback only. Never count scripted checks as participants.

| Session | Markdown misses / false stops | HandoffLatch misses / false stops | Preferred | Friction |
| --- | --- | --- | --- | --- |
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |
| 4 | | | | |
| 5 | | | | |

## M4 • First public release candidate

The public release candidate introduced the English quickstart, contribution guide and issue templates. Version 0.4.0 adds an installed demo, a verified read-only MCP configuration and [continuous integration](.github/workflows/ci.yml) on three platforms. Real participant feedback remains separate from synthetic checks.
