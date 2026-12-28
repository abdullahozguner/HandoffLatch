import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {fixture} from '../fixture.mjs'

test('quickstart shows a blocked resume and recovery outside the caller repository', t => {
  const f = fixture()
  t.after(f.clean)
  f.write('game.txt', 'caller work')
  assert.equal(f.run('save', 'Caller goal', 'Caller next').status, 0)
  const before = f.run('inspect', '--json').stdout
  const entry = fileURLToPath(new URL('../quickstart.mjs', import.meta.url))
  const r = spawnSync(process.execPath, [entry], {cwd:f.cwd, env:f.env, encoding:'utf8', timeout:30000})
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /CURRENT[\s\S]*STALE[\s\S]*content changed[\s\S]*CURRENT/)
  assert.doesNotMatch(r.stdout + r.stderr, /Caller goal|Caller next/)
  assert.equal(f.run('inspect', '--json').stdout, before)
  assert.equal(f.run('check').status, 0)
})
