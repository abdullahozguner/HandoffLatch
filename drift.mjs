// Keep the v1 storage format private. Only the report returned by compare()
// is suitable for explain output.
const sha256 = /^[0-9a-f]{64}$/
const objectId = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/
const statusCode = /^(?:\?\?| [AMTD]|[MAT][ MTD]|D |DD|AU|UD|UA|DU|AA|UU)$/
const isText = value => typeof value === 'string' && value.trim().length > 0
const isDigest = value => typeof value === 'string' && sha256.test(value)
export const deleted = status => status[1] === 'D' || status === 'D '

function validBranch(name) {
  return isText(name) && name.isWellFormed() && !/[\x00-\x20\x7f~^:?*\\[]/.test(name)
    && !name.includes('..') && !name.includes('@{') && !name.endsWith('.')
    && name.split('/').every(part => part && !part.startsWith('.') && !part.endsWith('.lock'))
}

function validPath(path) {
  return typeof path === 'string' && path.isWellFormed() && !path.includes('\0')
    && path.split('/').every(part => part && part !== '.' && part !== '..')
}

export function validNote(note) {
  if (note?.version !== 1 || ![note.goal, note.next, note.checks].every(isText)) return false
  const date = new Date(note.at)
  if (typeof note.at !== 'string' || !Number.isFinite(date.valueOf()) || date.toISOString() !== note.at) return false
  const state = note.state
  if (!validBranch(state?.branch) || typeof state.head !== 'string' || !objectId.test(state.head)
    || !isDigest(state.index) || !Array.isArray(state.files)) return false

  const seen = new Map()
  const modes = state.fileModes
  if (modes !== undefined && (!modes || typeof modes !== 'object' || Array.isArray(modes))) return false
  let livePaths = 0
  for (const row of state.files) {
    if (!Array.isArray(row) || row.length !== 3) return false
    const [path, status, digest] = row
    if (!validPath(path) || typeof status !== 'string' || !statusCode.test(status)) return false
    if (deleted(status)) {
      if (digest !== 'deleted') return false
    } else {
      if (!isDigest(digest)) return false
      livePaths++
      if (modes && (!Object.hasOwn(modes, path) || !['100644','100755','120000'].includes(modes[path]))) return false
    }
    // Git can report a staged deletion and its untracked replacement together.
    if (seen.has(path)) {
      const previous = seen.get(path)
      if (!(previous === 'D ' && status === '??' || previous === '??' && status === 'D ')) return false
      seen.set(path, 'both')
    } else seen.set(path, status)
  }
  // Older v1 records have no mode map. A supplied map must be complete and exact.
  return !modes || Object.keys(modes).length === livePaths
}

function groupByPath(files) {
  const groups = new Map()
  for (const [path, status, digest] of files) {
    if (!groups.has(path)) groups.set(path, [])
    const rows = groups.get(path)
    if (status === 'D ') rows.unshift({status, digest})
    else rows.push({status, digest})
  }
  return groups
}

function modeChange(saved, current, path) {
  if (!saved || !current || !Object.hasOwn(saved, path) || !Object.hasOwn(current, path)) return null
  if (saved[path] === current[path]) return null
  return saved[path] === '120000' || current[path] === '120000' ? 'file type changed' : 'executable bit changed'
}

export function compare(saved, current) {
  const branch = saved.branch === current.branch ? null : {before:saved.branch, after:current.branch}
  const head = saved.head === current.head ? null : {before:saved.head.slice(0,10), after:current.head.slice(0,10)}
  const indexChanged = saved.index !== current.index
  const oldFiles = groupByPath(saved.files)
  const newFiles = groupByPath(current.files)
  const names = new Set([...oldFiles.keys(), ...newFiles.keys()])
  const paths = []
  // Explanatory text stays separate from the stable explain JSON schema.
  const details = new Map()
  for (const path of [...names].sort()) {
    const before = oldFiles.get(path) ?? []
    const after = newFiles.get(path) ?? []
    const sameStatus = before.length === after.length && before.every((row, i) => row.status === after[i].status)
    const mode = modeChange(saved.fileModes, current.fileModes, path)
    if (sameStatus) {
      const content = before.some((row, i) => row.digest !== after[i].digest)
      if (!mode && !content) continue
      details.set(path, [mode, content && 'content changed'].filter(Boolean).join(', '))
    } else if (mode) details.set(path, mode)
    const change = !before.length ? 'added' : !after.length ? 'removed' : 'updated'
    paths.push({path, change, before:before.map(row => row.status), after:after.map(row => row.status)})
  }
  const status = branch || head || indexChanged || paths.length ? 'STALE' : 'CURRENT'
  return {report:{version:1, status, branch, head, indexChanged, paths}, details}
}

// JSON escapes C0 controls. Also escape DEL, C1, line separators and bidi controls
// so that terminal output cannot reorder or split records.
export function printable(value, indent) {
  return JSON.stringify(value, null, indent).replace(/[\x7f-\x9f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/g,
    c => '\\u' + c.charCodeAt(0).toString(16).padStart(4,'0'))
}

export function describe({status, branch, head, indexChanged, paths}, details) {
  if (status === 'CURRENT') return 'CURRENT | No drift detected.'
  const lines = ['STALE | Changes since save']
  if (branch) lines.push('Branch: ' + printable(branch.before) + ' -> ' + printable(branch.after))
  if (head) lines.push('HEAD: ' + head.before + ' -> ' + head.after)
  if (indexChanged) lines.push('Index: changed')
  if (paths.length) lines.push('Dirty paths (removed means the path left this set and may now be clean):')
  for (const entry of paths.slice(0, 20)) {
    const {path, change, before, after} = entry
    const from = printable(before)
    const to = printable(after)
    const codes = from === to ? to : from + ' -> ' + to
    const reason = details.has(path) ? ' (' + details.get(path) + ')' : ''
    lines.push('  ' + change + ' ' + printable(path) + ' ' + codes + reason)
  }
  if (paths.length > 20) lines.push('... ' + (paths.length - 20) + ' more (use explain --json)')
  return lines.join('\n')
}
