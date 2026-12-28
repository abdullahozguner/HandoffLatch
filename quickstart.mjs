import assert from 'node:assert/strict'
import {fixture} from './fixture.mjs'

const {git, write, run, clean} = fixture()
const status = () => git('status', '--porcelain').toString().trimEnd()
const saved = 'debounceMs = 250\n'
const goal = 'Review checkout timing'

try {
  write('game.txt', saved)
  const before = status()
  assert.equal(before, ' M game.txt')
  assert.equal(run('save', goal, 'Test two clicks 250 ms apart').status, 0)
  const first = run('resume', 'Codex')
  assert.equal(first.status, 0)
  assert.ok(first.stdout.includes(goal))
  console.log('1. Saved a task at 250 ms. Git shows "' + before + '".')
  console.log('   CURRENT | The next session can read the task.')

  write('game.txt', 'debounceMs = 400\n')
  const after = status()
  assert.equal(after, before)
  const blocked = run('resume', 'Codex')
  assert.equal(blocked.status, 2)
  assert.equal(blocked.stdout, '')
  assert.match(blocked.stderr, /STALE/)
  assert.ok(!blocked.stderr.includes(goal))
  const why = run('explain')
  assert.equal(why.status, 2)
  assert.match(why.stdout, /content changed/)
  console.log('2. Changed 250 to 400 ms. Git still shows "' + after + '".')
  console.log('   STALE | Task withheld (exit 2).')
  console.log(why.stdout.trim().split('\n').find(line => line.includes('content changed')))

  write('game.txt', saved)
  const restored = run('resume', 'Codex')
  assert.equal(restored.status, 0)
  assert.ok(restored.stdout.includes(goal))
  console.log('3. Restored 250 ms in the demo repository.')
  console.log('   CURRENT | The original task is available again.')
} finally {
  clean()
}
