import {randomUUID} from 'node:crypto'
import {closeSync, linkSync, lstatSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync} from 'node:fs'
import {printable, validNote} from './drift.mjs'
import {CliError} from './errors.mjs'

const maxInput = 64 * 1024
const maxField = 16 * 1024
const keys = ['goal', 'next', 'checks']

export async function readInput() {
  const chunks = []
  let size = 0
  let data
  try {
    for await (const chunk of process.stdin) {
      size += chunk.length
      if (size > maxInput) throw new CliError('Standard input exceeds 64 KiB.')
      chunks.push(chunk)
    }
    data = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(Buffer.concat(chunks)))
  } catch (error) {
    if (error instanceof CliError) throw error
    throw new CliError('Expected one UTF-8 JSON object on standard input.')
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).some(k => !keys.includes(k))) {
    throw new CliError('Use only goal, next and optional checks in the JSON object.')
  }
  const {goal, next, checks = 'Unverified'} = data
  if (![goal, next, checks].every(value => typeof value === 'string' && value.trim() &&
    value.isWellFormed() && Buffer.byteLength(value) <= maxField)) {
    throw new CliError('Provide goal, next and optional checks as nonblank strings of at most 16 KiB each.')
  }
  return {goal, next, checks}
}

export function loadNote(path) {
  let note
  try {
    if (!lstatSync(path).isFile()) throw new Error()
    note = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(readFileSync(path)))
  } catch {
    throw new CliError('Missing or unreadable handoff. Run save after reviewing the workspace.')
  }
  if (!validNote(note)) throw new CliError('Invalid handoff.')
  return note
}

function writeNew(path, data) {
  const fd = openSync(path, 'wx', 0o600)
  try { writeFileSync(fd, data) }
  finally { closeSync(fd) }
}

function publishCheckpoint(tmp, path, data) {
  try {
    linkSync(tmp, path)
  } catch (error) {
    if (!['EPERM','ENOTSUP','EOPNOTSUPP'].includes(error.code)) throw error
    // Exclusive creation protects a concurrent winner. Never rename over a
    // competing save or unlink the destination on failure: it may have changed.
    writeNew(path, data)
  }
}

export function saveNote(path, note, {createOnly = false} = {}) {
  if (!validNote(note)) throw new CliError('Unsupported snapshot. Check git status and HEAD.')
  const data = JSON.stringify(note)
  const tmp = path + '.' + randomUUID()
  const fd = openSync(tmp, 'wx', 0o600)
  let moved = false
  try {
    try { writeFileSync(fd, data) }
    finally { closeSync(fd) }
    if (createOnly) publishCheckpoint(tmp, path, data)
    else {
      renameSync(tmp, path)
      moved = true
    }
  } catch (error) {
    if (createOnly && error.code === 'EEXIST') throw new CliError('Another session saved a note. Retry handoff.')
    throw error
  } finally {
    if (!moved) unlinkSync(tmp)
  }
}

export function inspect(note, report, redacted, json) {
  const view = {
    version:1, inspectionOnly:true, redacted, status:report.status,
    savedEntries:note.state.files.length, changedPaths:report.paths.length
  }
  if (!redacted) Object.assign(view, {
    at:note.at, head:note.state.head.slice(0, 10), branch:note.state.branch,
    goal:note.goal, next:note.next, checks:note.checks
  })
  if (json) return printable(view)
  return report.status + ' | Inspection only. Do not resume on the basis of this view.\n' + printable(view, 2)
}
