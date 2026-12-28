import assert from 'node:assert/strict'
import {chmodSync, lstatSync} from 'node:fs'
import {join} from 'node:path'
import {fixture} from './fixture.mjs'

const {cwd, run, runWithInput, write, clean} = fixture()
function show(code, ...args) {
  const result = run(...args)
  console.log('> node cli.mjs', ...args, '\n' + result.stdout + result.stderr)
  assert.equal(result.status, code)
  return result.stdout
}

try {
  write('game.txt', 'v2')
  const preview = JSON.parse(show(0, 'context', '--json', '--redacted'))
  assert.equal(preview.counts.unstaged, 1)
  assert.equal(preview.entries, undefined)
  const input = {goal:'Fix double checkout', next:'Test two fast clicks', checks:'Manual test pending'}
  const saved = runWithInput(JSON.stringify(input), 'save', '--stdin')
  console.log('> node cli.mjs save --stdin\n' + saved.stdout)
  assert.equal(saved.status, 0)
  assert.doesNotMatch(show(0, 'inspect', '--redacted'), /checkout|game\.txt/)
  show(0, 'resume', 'Codex', '--redacted')
  show(0, 'resume', 'Codex')
  show(0, 'explain')
  console.log('Editing game.txt again without changing its Git status.\n')
  write('game.txt', 'v3')
  assert.equal(show(2, 'resume', 'Codex'), '')
  assert.equal(show(2, 'resume', 'Codex', '--redacted'), '')
  const review = JSON.parse(show(2, 'inspect', '--json', '--redacted'))
  assert.equal(review.inspectionOnly, true)
  assert.equal(review.status, 'STALE')
  assert.equal(review.goal, undefined)
  assert.match(show(2, 'explain'), /content changed/)
  const report = JSON.parse(show(2, 'explain', '--json'))
  assert.equal(report.version, 1)
  assert.equal(report.status, 'STALE')
  assert.deepEqual(report.paths, [{path:'game.txt', change:'updated', before:[' M'], after:[' M']}])
  const file = join(cwd, 'game.txt')
  const mode = lstatSync(file).mode & 0o777
  show(0, 'save', 'Review checkout', 'Verify file mode')
  chmodSync(file, mode ^ 0o100)
  if ((lstatSync(file).mode ^ mode) & 0o100) {
    console.log('Only the owner execute bit changed. The file bytes are identical.')
    assert.match(show(2, 'explain'), /executable bit changed/)
    assert.equal(show(2, 'resume', 'Codex', '--redacted'), '')
  } else {
    console.log('This filesystem does not expose executable-bit changes. Skipping that example.')
    show(0, 'check')
  }
  console.log('Demo passed. Exit 2 was expected for each detected change.')
} finally {
  clean()
}
