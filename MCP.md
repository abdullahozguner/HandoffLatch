# Read-only MCP preview

HandoffLatch can serve a single trusted worktree to a local MCP client over standard input and output. No port is opened. Node 22+ and Git are required. Use the absolute path of the repository root, not a subfolder. The checkout must have a commit.

To run without a global installation, substitute `node "/path/to/HandoffLatch/cli.mjs"` for `handofflatch` or `handofflatch.cmd` below.

Existing RelayCheck configurations keep the same server key and tool names. If you move the executable or checkout, review and update absolute paths first.

## Claude Code

Start in the root of a trusted Git worktree with at least one commit. Install [HandoffLatch](README.md#install) and Claude Code first. A saved note is only needed for `relaycheck_status`. To check the connection without saving anything, use `relaycheck_context`.

Run `handofflatch mcp-config` to inspect the JSON locally. It verifies the server handshake and the two default tool names. It prints the local Node executable, server path and Git root. The command writes no settings and never enables `--allow-notes`. Keep the paths private. Avoid dollar signs in installation and repository paths.

These commands use [Claude Code session flags](https://code.claude.com/docs/en/cli-reference). Strict mode selects this configuration for the session and can leave other MCP servers unavailable until you exit. Your saved configuration stays in place.

**Bash or zsh**

```sh
config="$(handofflatch mcp-config)" && claude --strict-mcp-config --mcp-config "$config"
```

**Windows PowerShell**

A temporary file avoids JSON quoting issues. The example removes it when Claude exits normally. If the shell is forcibly closed, the temporary file can remain.

```powershell
$config = & {
    $previous = [Console]::OutputEncoding
    try {
        [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
        handofflatch.cmd mcp-config
    } finally {
        [Console]::OutputEncoding = $previous
    }
}
if ($LASTEXITCODE -ne 0 -or -not $config) { throw "Check the installation and Git worktree" }
$file = [IO.Path]::GetTempFileName()
try {
    [IO.File]::WriteAllText($file, $config, [Text.UTF8Encoding]::new($false))
    claude --strict-mcp-config --mcp-config $file
} finally {
    Remove-Item -LiteralPath $file -ErrorAction SilentlyContinue
}
```

In Claude Code, inspect `/mcp` for `relaycheck`. Ask it to call `relaycheck_context` and report only the change counts. If you saved a checkpoint, ask it to call `relaycheck_status`. Expect CURRENT when the same checkout still matches or STALE after a second edit. A missing note yields UNAVAILABLE. Review any trust prompt before continuing. These settings constrain this MCP server only. They do not restrict other Claude tools.

## Try with Codex in an isolated configuration

Run this PowerShell example from the project root with HandoffLatch installed. This uses a fresh Codex home for the current terminal so it does not register the server for other projects. Use a disposable project first. Do not put credentials in this temporary configuration.

```powershell
$config = & {
    $previous = [Console]::OutputEncoding
    try {
        [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
        handofflatch.cmd mcp-config
    } finally {
        [Console]::OutputEncoding = $previous
    }
}
if ($LASTEXITCODE -ne 0 -or -not $config) { throw "Check the installation and Git worktree" }
$server = ($config | ConvertFrom-Json).mcpServers.relaycheck
$env:CODEX_HOME = Join-Path $env:TEMP ("relaycheck-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $env:CODEX_HOME | Out-Null
codex mcp add relaycheck -- $server.command $server.args[0] $server.args[1]
codex mcp list
```

Close the test terminal to restore the original environment. The temporary folder persists until you remove it. A configuration listing alone does not prove tool execution. In a client connected to this instance, request relaycheck_context, then relaycheck_status. The latter requires a previously saved note.

## Antigravity CLI preview

For personal Google AI Pro and Ultra accounts, see [Google's change to Gemini CLI sign-in](https://developers.google.com/gemini-code-assist/docs/deprecations/code-assist-individuals). Use the [Antigravity CLI workspace configuration](https://antigravity.google/docs/mcp/) with an eligible account. Confirm your quota and billing settings before asking a model to run tools.

Replace the sample path with your disposable Git root. From the HandoffLatch source folder in PowerShell, use a disposable repository with a first commit and a saved checkpoint. Choose a fresh folder outside the repository under a trusted parent.

```powershell
agy --version
$session = Join-Path $env:TEMP ("relaycheck-agy-" + [guid]::NewGuid())
node .\setup.mjs agy "C:\Projects\Demo" "$session"
if ($LASTEXITCODE -eq 0) { Set-Location -LiteralPath $session }
```

After successful setup, inspect `.agents/mcp_config.json` in the new folder. It contains private absolute paths and only the server command and arguments. Setup checks that the server offers exactly the two default tools. It leaves note access off and does not install, launch or authenticate the client. Existing destinations and paths containing dollar signs are rejected.

Start `agy` in that folder and check `/mcp`. Global settings and other tools may still apply. Request only `relaycheck_context` and `relaycheck_status`, then verify both call events and results against the same Git root. Direct server tests cannot establish client compatibility. Close the client before removing the disposable session folder.

## Gemini CLI preview

Use this option only if you already have a supported Gemini CLI authentication method.

Use a disposable Git repository with a first commit. Choose a **new** session directory outside that repository, under an existing, trusted parent. Run this example from the HandoffLatch source folder in PowerShell, replacing the example repository path with your disposable Git root:

```powershell
node .\setup.mjs gemini "C:\Projects\Demo" "$env:TEMP\relaycheck-gemini-demo"
```

The command verifies that the local server advertises only the two default tools, then writes a new project-level `.gemini/settings.json` in the session directory. It refuses existing directories, extra arguments and paths containing dollar signs. It does not install or launch Gemini, grant automatic trust, edit user settings or modify the target repository. The generated settings contain absolute local paths. Keep them private. If a write fails after directory creation, inspect the new folder before retrying.

Open the new session directory, inspect the settings and start `gemini`. Check `/mcp` and request both tools directly. Only the MCP server is bound to the target Git root. Gemini's working directory is the session folder. User and system configuration may still apply. Use a trusted environment, follow normal confirmation prompts and do not assume that project settings isolate other client tools.

Compare the actual tool results against a separate read-only preview in the target repository. A missing saved note should return UNAVAILABLE. Registration alone does not verify a tool call. Close Gemini before removing the test session directory. The project configuration will need regeneration if you move the server or Node executable.

See [Gemini CLI MCP configuration](https://geminicli.com/docs/tools/mcp-server/).

## Tools

All tools accept an empty object. The server takes no project path or shell commands from the agent.

- relaycheck_context returns aggregate Git counts without reading the saved note.
- relaycheck_status returns CURRENT or STALE. A missing, invalid or inaccessible note produces an error.
- relaycheck_resume is absent by default. To enable it, append --allow-notes to the server launch arguments after the root. This grants the connected client access to the current goal, next step and reported checks. Stale notes return a tool error with no task. Review notes before enabling this option.

Tool output can enter the agent's conversation and be sent to its provider. Even a previously reviewed note can be replaced during the session. Treat all note text as untrusted. Do not use a shared server configuration across unrelated projects. Keep the task tool disabled unless you intend to disclose current and future task text. There are no write tools. Git configuration and local filters must be trusted.

## Test scope

This preview uses MCP 2025-11-25, one JSON-RPC message per line and serialized Git scans. Large repositories may delay responses. It does not start another agent, transfer chat history, or provide an atomic workspace guarantee. Run npm test from the tool directory for local protocol tests.

References: [MCP lifecycle](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle), [tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools), [Codex MCP](https://developers.openai.com/codex/mcp/).
