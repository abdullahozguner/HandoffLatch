import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {fixture} from '../fixture.mjs'

test('HandoffLatch keeps the original executable alias and worktree record', t => {
  const f = fixture()
  t.after(f.clean)
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)))
  assert.equal(manifest.name, 'handofflatch')
  assert.notEqual(manifest.private, true)
  assert.equal(manifest.publishConfig.access, 'public')
  assert.ok(manifest.files.includes('quickstart.mjs'))
  assert.equal(manifest.license, 'MIT')
  assert.equal(manifest.bin.handofflatch, './cli.mjs')
  assert.equal(manifest.bin.relaycheck, manifest.bin.handofflatch)
  const help = f.run('--help')
  assert.equal(help.status, 0)
  assert.ok(help.stdout.startsWith('HandoffLatch ' + manifest.version + ' |'))
  assert.equal(f.run('save', 'Demo goal', 'Demo step').status, 0)
  const path = join(f.cwd, '.git', 'relaycheck-v1.json')
  const saved = readFileSync(path)
  assert.equal(JSON.parse(saved).version, 1)
  assert.equal(f.run('resume', 'Codex').status, 0)
  f.write('game.txt', 'changed')
  const blocked = f.run('resume', 'Codex')
  assert.equal(blocked.status, 2)
  assert.equal(blocked.stdout, '')
  assert.deepEqual(readFileSync(path), saved)
})
