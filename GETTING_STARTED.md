# Getting started with HandoffLatch 0.4.0-rc.1

Extract the archive outside the project you plan to check. You need Node.js 22 or later and Git on your PATH. No package installation is required.

## Run the demo

Open PowerShell in the folder containing `package.json`.

```powershell
node --version
git --version
npm.cmd test
npm.cmd run demo
```

On macOS or Linux, use `npm` instead of `npm.cmd`. The demo creates a temporary repository and cleans it up on exit. Expect CURRENT, then STALE and a JSON report. The last example changes only the owner execute bit where supported. The demo reports a skip for that example on filesystems without this capability.

After upgrading, review the working tree and save a fresh note. Older v1 notes remain readable but lack historical file types and executable bits. Use 0.3.1 or newer for both save and resume to check those changes.

## Reproduce the second edit

To explore the commands yourself, start in the HandoffLatch folder. This example creates a new temporary repository with a unique name. It leaves the example on disk for inspection.

```powershell
$relay = (Resolve-Path .\cli.mjs).Path
$sample = Join-Path ([IO.Path]::GetTempPath()) ("relaycheck-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $sample | Out-Null
Push-Location $sample
git init -q -b main
Set-Content -LiteralPath game.txt -Value 'v1' -Encoding ascii -NoNewline
git add game.txt
git -c user.name=Example -c user.email=example@example.invalid commit -qm "Start example"

Set-Content -LiteralPath game.txt -Value 'v2' -Encoding ascii -NoNewline
& {
    $OutputEncoding = [Text.UTF8Encoding]::new($false)
    $example = @{goal="Fix double checkout"; next="Test two fast clicks"; checks="Manual test pending"}
    $example | ConvertTo-Json -Compress | node $relay save --stdin
}
node $relay inspect --redacted
node $relay resume Codex --redacted
node $relay explain

Set-Content -LiteralPath game.txt -Value 'v3' -Encoding ascii -NoNewline
node $relay explain
$report = node $relay explain --json | ConvertFrom-Json
$code = $LASTEXITCODE
$report.paths
$code
node $relay inspect --json --redacted
node $relay resume Codex --redacted
Pop-Location
```

The second edit should produce exit code `2` and one `updated` entry for `game.txt`. The Git status remains `" M"` throughout. Redacted inspection shows the stale status and counts. The final resume deliberately warns on stderr and exits 2. All of these checks leave the saved note intact.

The example uses harmless literals which can appear in your shell history. For a real note, avoid typing the note text into the command line. Do not include secrets.

## Use a real project

With `$relay` still set, open a trusted Git worktree with a first commit. Run `node $relay check` to see whether a note exists. A missing note returns exit code 1. Only run `save` when you intend to replace the previous handoff.

```powershell
& {
    $OutputEncoding = [Text.UTF8Encoding]::new($false)
    $goal = Read-Host "Goal"
    $next = Read-Host "Next action"
    @{goal=$goal; next=$next} | ConvertTo-Json -Compress | node $relay save --stdin
}
node $relay check
node $relay inspect --redacted
node $relay explain --json
node $relay resume Claude
```

`Read-Host` displays your answers. Terminal logs or transcripts may capture them. The example scopes UTF-8 input encoding to the script block, including on Windows PowerShell 5.1. Use a UTF-8 terminal to read Unicode output.

For private local review, `node $relay inspect` and `node $relay inspect --json` display the saved note even when stale. Avoid sharing this output. A stale resume withholds the task. If the worktree has changed, reconcile it with the user request before saving another note. See [Privacy](PRIVACY.md) and the [README](README.md) for details.
