import test from 'node:test'
import assert from 'node:assert/strict'
import {chmodSync, lstatSync, readFileSync, symlinkSync, unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {fixture} from '../fixture.mjs'
import {compare, describe, validNote} from '../drift.mjs'

const record = '.git/relaycheck-v1.json'
const secret = 'PRIVATE_TASK'

function setup(t) {
  const f = fixture()
  t.after(f.clean)
  const save = () => assert.equal(f.run('save', secret, 'PRIVATE_NEXT').status, 0)
  const read = () => JSON.parse(readFileSync(join(f.cwd, record), 'utf8'))
  return {...f, save, read}
}

function assertDrift(f, path, status, reason) {
  assert.equal(f.run('check').status, 2)
  for (const args of [[], ['Codex','--redacted']]) {
    const result = f.run('resume', ...args)
    assert.equal(result.status, 2)
    assert.equal(result.stdout, '')
    assert.doesNotMatch(result.stderr, /PRIVATE_|game\.txt/)
  }
  const text = f.run('explain')
  assert.equal(text.status, 2)
  assert.match(text.stdout, reason)
  assert.doesNotMatch(text.stdout, /content changed|PRIVATE_TASK|PRIVATE_NEXT/)
  const json = f.run('explain', '--json')
  assert.equal(json.status, 2)
  assert.deepEqual(JSON.parse(json.stdout), {
    version:1, status:'STALE', head:null, branch:null, indexChanged:false,
    paths:[{path, change:'updated', before:[status], after:[status]}]
  })
  const redacted = f.run('inspect', '--json', '--redacted')
  assert.equal(redacted.status, 2)
  assert.deepEqual(JSON.parse(redacted.stdout), {
    version:1, inspectionOnly:true, redacted:true, status:'STALE', savedEntries:1, changedPaths:1
  })
}

test('changing only the owner execute bit on an already modified tracked file is drift', t => {
  const f = setup(t)
  f.git('config','core.filemode','true')
  const path = join(f.cwd, 'game.txt')
  f.write('game.txt', 'changed')
  chmodSync(path, 0o644)
  const status = () => f.git('status','--porcelain=v1').toString()
  assert.equal(status(), ' M game.txt\n')
  f.save()
  assert.equal(f.run('check').status, 0)
  chmodSync(path, 0o755)
  if (!(lstatSync(path).mode & 0o100)) return t.skip('Filesystem does not expose the owner execute bit')
  assert.equal(status(), ' M game.txt\n')
  assertDrift(f, 'game.txt', ' M', /executable bit changed/)
  f.save()
  assert.equal(f.run('check').status, 0)
  chmodSync(path, 0o644)
  assert.equal(f.run('check').status, 2)
})

test('an untracked file replaced by a link with identical target text is drift', t => {
  const f = setup(t)
  const name = 'PRIVATE_FILE'
  const path = join(f.cwd, name)
  f.write(name, 'game.txt')
  const status = () => f.git('status','--porcelain=v1').toString()
  assert.equal(status(), '?? PRIVATE_FILE\n')
  f.save()
  assert.equal(f.run('check').status, 0)
  unlinkSync(path)
  try { symlinkSync('game.txt', path, 'file') }
  catch (error) {
    if (['EPERM','EACCES','ENOSYS','ENOTSUP'].includes(error.code)) return t.skip('File symlinks unavailable')
    throw error
  }
  assert.equal(status(), '?? PRIVATE_FILE\n')
  assertDrift(f, name, '??', /file type changed/)
  f.save()
  assert.equal(f.run('check').status, 0)
  unlinkSync(path)
  f.write(name, 'game.txt')
  assert.equal(f.run('check').status, 2)
})

test('mode comparisons work without native symlinks or executable bits', () => {
  const state = mode => ({
    head:'a'.repeat(40), branch:'main', index:'b'.repeat(64),
    files:[['__proto__','??','c'.repeat(64)]], fileModes:{['__proto__']:mode}
  })
  for (const [from, to, reason] of [
    ['100644','100755',/executable bit changed/], ['100755','100644',/executable bit changed/],
    ['100644','120000',/file type changed/], ['120000','100644',/file type changed/]
  ]) {
    const {report, details} = compare(state(from), state(to))
    assert.equal(report.status, 'STALE')
    assert.match(describe(report, details), reason)
    assert.equal(compare(state(from), state(from)).report.status, 'CURRENT')
  }
})

test('legacy v1 records compare normally without inferring historical file modes', t => {
  const f = setup(t)
  f.write('game.txt', 'second')
  f.save()
  const note = f.read()
  assert.equal(note.state.files[0].length, 3)
  assert.equal(note.state.fileModes['game.txt'], '100644')
  delete note.state.fileModes
  f.write(record, JSON.stringify(note))
  assert.equal(f.run('check').status, 0)
  f.write('game.txt', 'third')
  assert.equal(f.run('check').status, 2)
  assert.match(f.run('explain').stdout, /content changed/)
})

test('invalid, incomplete or extraneous mode metadata is rejected without a data leak', t => {
  const f = setup(t)
  f.write('game.txt', 'other')
  f.save()
  const note = f.read()
  for (const modes of [null, [], {}, 'PRIVATE_MODE', {'game.txt':100644}, {'game.txt':'100777'},
    {'game.txt':'100644', other:'120000'}, {'game.txt':'PRIVATE_MODE'}]) {
    note.state.fileModes = modes
    assert.equal(validNote(note), false)
    f.write(record, JSON.stringify(note))
    const result = f.run('resume')
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
    assert.doesNotMatch(result.stderr, /PRIVATE_/)
  }
})

test('mode metadata covers staged files, deletion and overlapping untracked replacements', t => {
  const f = setup(t)
  f.write('game.txt','staged')
  f.git('add','game.txt')
  f.save()
  assert.equal(f.read().state.fileModes['game.txt'], '100644')
  unlinkSync(join(f.cwd,'game.txt'))
  assert.equal(f.run('check').status, 2)
  f.save()
  const deleted = f.read()
  assert.equal(deleted.state.files[0][2], 'deleted')
  assert.equal(f.run('check').status, 0)
  deleted.state.fileModes = {'game.txt':'100644'}
  assert.equal(validNote(deleted), false)
  f.git('add','-u')
  f.write('game.txt','replacement')
  f.save()
  assert.deepEqual(f.read().state.fileModes, {'game.txt':'100644'})
  assert.equal(f.run('check').status, 0)
})
