import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {closeSync, constants, fstatSync, lstatSync, openSync, readlinkSync, readSync} from 'node:fs'
import {join} from 'node:path'
import {deleted} from './drift.mjs'
import {CliError} from './errors.mjs'

const utf8 = new TextDecoder('utf-8', {fatal:true, ignoreBOM:true})
const limit = 32 * 1024 * 1024
const hash = data => createHash('sha256').update(data).digest('hex')
const stats = {bigint:true}

function git(...args) {
  let output
  try {
    output = execFileSync('git', ['--no-optional-locks', ...args], {
      stdio:['ignore','pipe','pipe'], maxBuffer:limit,
      env:{...process.env, GIT_NO_LAZY_FETCH:'1', GIT_TERMINAL_PROMPT:'0'}
    })
  } catch (error) {
    if (error.code === 'ENOBUFS' || error.stdout?.length > limit || error.stderr?.length > limit) {
      throw new CliError('Git output exceeded the 32 MiB limit. Reduce the working set and retry.')
    }
    throw new CliError('Git failed. Use a trusted repository with at least one commit. Check git status and HEAD.')
  }
  try { return utf8.decode(output) }
  catch { throw new CliError('Unsupported Git output encoding. Use UTF-8 paths and branch names.') }
}

const gitLine = (...args) => git(...args).replace(/\r?\n$/, '')

export function worktree() {
  const root = gitLine('rev-parse', '--show-toplevel')
  const path = join(gitLine('rev-parse', '--absolute-git-dir'), 'relaycheck-v1.json')
  return {root, path}
}

function repositoryState(root) {
  // Abbreviated refs can change just because a tag has the same name.
  const [head, ref] = gitLine('-C', root, 'rev-parse', 'HEAD', '--symbolic-full-name', 'HEAD').split(/\r?\n/)
  const branch = ref?.replace(/^refs\/heads\//, '')
  if (!branch || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(head)) throw new CliError('Cannot resolve HEAD.')
  const index = hash(git('-C', root, 'ls-files', '--stage', '-z'))
  const status = git('-C', root, 'status', '--porcelain=v1', '--no-renames', '--untracked-files=all', '-z')
  return {head, branch, index, status}
}

function changed() {
  throw new CliError('Workspace changed during the scan. Pause edits and retry.')
}

function verify(before, after, opening = false) {
  // On Windows, Node 22 may return dev=0 for lstat but a real device ID for fstat.
  const missingDevice = opening && process.platform === 'win32' && before.dev === 0n
  if ((!missingDevice && before.dev !== after.dev) || before.ino !== after.ino || before.mode !== after.mode ||
      before.size !== after.size || before.mtimeNs !== after.mtimeNs || before.ctimeNs !== after.ctimeNs) changed()
}

function digestFile(path, before, buffer) {
  if (before.isSymbolicLink()) return hash(readlinkSync(path, {encoding:'buffer'}))
  if (!before.isFile()) throw new CliError('Unsupported file or dirty submodule. Check git status.')
  // One reusable buffer avoids a stream and async iterator for every small file.
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0))
  try {
    const opened = fstatSync(fd, stats)
    verify(before, opened, true)
    const digest = createHash('sha256')
    let remaining = Number(before.size)
    while (remaining > 0) {
      const n = readSync(fd, buffer, 0, Math.min(buffer.length, remaining), null)
      if (!n) changed()
      digest.update(buffer.subarray(0, n))
      remaining -= n
    }
    verify(opened, fstatSync(fd, stats))
    return digest.digest('hex')
  } finally {
    closeSync(fd)
  }
}

export function snapshot(root) {
  const {head, branch, index, status} = repositoryState(root)
  const buffer = Buffer.allocUnsafe(128 * 1024)
  const files = []
  // Preserve the v1 three-element rows. A live path can also have a deletion row.
  const fileModes = Object.create(null)
  const observed = []
  try {
    for (const row of status.split('\0')) {
      if (!row) continue
      const code = row.slice(0, 2)
      const name = row.slice(3)
      let digest = 'deleted'
      if (!deleted(code)) {
        const path = join(root, name)
        const before = lstatSync(path, stats)
        digest = digestFile(path, before, buffer)
        // Git distinguishes regular files by the owner's execute bit.
        fileModes[name] = before.isSymbolicLink() ? '120000' : (before.mode & 0o100n) ? '100755' : '100644'
        observed.push([path, before])
      }
      files.push([name, code, digest])
    }
    const end = repositoryState(root)
    if (branch !== end.branch || head !== end.head || index !== end.index || status !== end.status) changed()
    // Git status alone cannot reveal a second edit to an already dirty file.
    for (const [path, before] of observed) verify(before, lstatSync(path, stats))
  } catch (error) {
    if (['ENOENT','ENOTDIR','ELOOP','ESTALE'].includes(error.code)) changed()
    throw error
  }
  const state = {branch, head, index, files}
  if (observed.length) state.fileModes = fileModes
  return state
}
