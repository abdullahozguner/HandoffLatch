import {printable} from './drift.mjs'

const conflicts = new Set(['DD','AU','UD','UA','DU','AA','UU'])

export function summarize(files) {
  const paths = new Set()
  const counts = {paths:0, staged:0, unstaged:0, untracked:0, conflicted:0}
  for (const [name, status] of files) {
    paths.add(name)
    if (conflicts.has(status)) counts.conflicted++
    else if (status === '??') counts.untracked++
    else {
      if (status[0] !== ' ') counts.staged++
      if (status[1] !== ' ') counts.unstaged++
    }
  }
  counts.paths = paths.size
  return counts
}

function reviewSteps(counts) {
  const steps = []
  if (counts.conflicted) steps.push('Review conflicts with git status before continuing.')
  if (counts.staged) steps.push('Review staged changes with git diff --cached.')
  if (counts.unstaged) steps.push('Review working tree changes with git diff.')
  if (counts.untracked) steps.push('Check new paths with git status --short --untracked-files=all.')
  return steps
}

export function workspaceSummary(files) {
  const counts = summarize(files)
  return {counts, review:reviewSteps(counts)}
}

export function contextView(state, redacted, json) {
  const counts = summarize(state.files)
  const view = {version:1, scope:'workspace-only', redacted, counts}
  if (!redacted) {
    const entries = state.files.slice(0,25).map(([path,status]) => ({path,status}))
    Object.assign(view, {
      branch:state.branch, head:state.head.slice(0,10), entries,
      omitted:state.files.length - entries.length, review:reviewSteps(counts)
    })
  }
  if (json) return printable(view)
  const lines = ['Workspace only | Handoff freshness and tests have not been checked.']
  if (!redacted) lines.push('Branch: ' + printable(view.branch) + ' | HEAD: ' + view.head)
  lines.push(counts.paths === 0 ? 'No Git changes detected.' :
    counts.paths + ' unique paths | ' + counts.staged + ' staged | ' + counts.unstaged +
    ' unstaged | ' + counts.untracked + ' untracked | ' + counts.conflicted + ' conflicted')
  if (!redacted) {
    for (const row of view.entries) lines.push('  ' + row.status + ' ' + printable(row.path))
    if (view.omitted) lines.push('  ... ' + view.omitted + ' more status rows')
    lines.push(...view.review)
  }
  return lines.join('\n')
}
