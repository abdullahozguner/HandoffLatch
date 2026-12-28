import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {readFileSync, readdirSync, symlinkSync, unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {fixture} from '../fixture.mjs'

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url))
const privateText = {goal:'PRIVATE_GOAL', next:'PRIVATE_NEXT', checks:'PRIVATE_CHECK'}
const payload = JSON.stringify(privateText)

function scenario(name, fn) {
  test(name, t => {
    const f = fixture()
    t.after(f.clean)
    const note = () => readFileSync(join(f.cwd, '.git', 'relaycheck-v1.json'), 'utf8')
    const save = () => assert.equal(f.run('save', ...Object.values(privateText)).status, 0)
    const invoke = (args, input = '') => spawnSync(process.execPath, args, {
      cwd:f.cwd, encoding:'utf8', input, env:f.env
    })
    const stdin = input => invoke([cli, 'save', '--stdin'], input)
    // Inject a deterministic failure in the child only. No production test switches.
    const probe = (code, ...args) => {
      f.write('.git/probe.mjs', [
        "import fs from 'node:fs'",
        "import cp from 'node:child_process'",
        "import {syncBuiltinESMExports} from 'node:module'",
        code, 'syncBuiltinESMExports()'
      ].join('\n'))
      const url = pathToFileURL(join(f.cwd, '.git/probe.mjs')).href
      return invoke(['--import', url, cli, ...args])
    }
    fn({...f, note, save, stdin, probe}, t)
  })
}

function fails(result) {
  assert.equal(result.status, 1)
  assert.equal(result.stdout, '')
  assert.doesNotMatch(result.stderr, /PRIVATE_|SyntaxError|relaycheck-v1\.json|at file:/)
}

scenario('a tag sharing the branch name does not cause drift', ({git, save, run}) => {
  save()
  git('tag', 'main')
  assert.equal(run('check').status, 0)
  git('checkout', '--detach', '-q')
  assert.deepEqual(JSON.parse(run('explain','--json').stdout).branch, {before:'main', after:'HEAD'})
})

scenario('Windows path stats may omit the device ID while descriptor stats supply it', ({write, probe}) => {
  write('game.txt','changed')
  const code = [
    'const pathStat = fs.lstatSync, handleStat = fs.fstatSync',
    'fs.lstatSync = (...args) => Object.assign(pathStat(...args), {dev:0n})',
    'fs.fstatSync = (...args) => Object.assign(handleStat(...args), {dev:123n})'
  ].join('\n')
  const result = probe(code, 'save', 'Goal', 'Action')
  assert.equal(result.status, process.platform === 'win32' ? 0 : 1)
  const replaced = code + '\nfs.fstatSync = (...args) => Object.assign(handleStat(...args), {dev:123n, ino:-1n})'
  fails(probe(replaced, 'save', 'Goal', 'Action'))
})

scenario('stdin accepts UTF-8 and a BOM, preserves fields and defaults checks', ({stdin, note, run}) => {
  const data = {goal:'PRIVATE_GOAL ✨', next:'line\nnext'}
  const result = stdin('\ufeff' + JSON.stringify(data) + '\r\n')
  assert.equal(result.status, 0)
  assert.doesNotMatch(result.stdout + result.stderr, /PRIVATE_/)
  assert.equal(JSON.parse(note()).checks, 'Unverified')
  assert.equal(JSON.parse(note()).goal, data.goal)
  assert.equal(stdin(payload).status, 0)
  assert.equal(JSON.parse(note()).version, 1)
  assert.match(run('resume','Gemini').stdout, /PRIVATE_CHECK/)
})

scenario('invalid stdin never exposes data or replaces a valid handoff', ({save, stdin, note, run}) => {
  save()
  const before = note()
  for (const input of ['', 'null', '[]', 'PRIVATE_BAD', payload + payload, '{"goal":"PRIVATE_"}',
    Buffer.from([0xff]), ' '.repeat(65537), ...[
      {goal:123}, {goal:null}, {next:[]}, {next:'   '}, {checks:{}}, {checks:''},
      {extra:'PRIVATE_UNKNOWN'}, {goal:'✨'.repeat(5462)}, {next:'\ud800'}
    ].map(fields => JSON.stringify({...privateText, ...fields}))]) {
    fails(stdin(input))
    assert.equal(note(), before)
  }
  fails(run('save','--stdin','PRIVATE_UNUSED'))
  assert.equal(note(), before)
})

scenario('exact stdin byte limits are accepted', ({stdin}) => {
  const data = JSON.stringify({goal:'a'.repeat(16384), next:'b'})
  assert.equal(stdin(data.padEnd(65536)).status, 0)
  fails(stdin(data.padEnd(65537)))
})

scenario('inspection is explicit and read-only even when stale', ({save, write, run, note}) => {
  write('PRIVATE_PATH','PRIVATE_BODY')
  save()
  const before = note()
  for (const code of [0,2]) {
    if (code) write('PRIVATE_PATH','PRIVATE_EDIT')
    const result = run('inspect','--json')
    assert.equal(result.status, code)
    assert.equal(result.stderr, '')
    const view = JSON.parse(result.stdout)
    assert.equal(view.version, 1)
    assert.equal(view.inspectionOnly, true)
    assert.equal(view.status, code ? 'STALE' : 'CURRENT')
    assert.equal(view.goal, privateText.goal)
    assert.equal(view.savedEntries, 1)
    assert.equal(view.changedPaths, code ? 1 : 0)
    assert.doesNotMatch(result.stdout, /PRIVATE_BODY|PRIVATE_EDIT|PRIVATE_PATH|[0-9a-f]{40}/)
    const text = run('inspect')
    assert.equal(text.status, code)
    assert.match(text.stdout, /inspection only/i)
    assert.match(text.stdout, /PRIVATE_GOAL/)
    assert.equal(note(), before)
  }
  assert.equal(run('resume').stdout, '')
})

scenario('redacted views use an allowlist and stale resume never emits a task', ({git, write, save, run, note}) => {
  git('checkout','-qb','PRIVATE_BRANCH')
  write('PRIVATE_FILE','PRIVATE_DATA')
  save()
  const saved = JSON.parse(note())
  for (const stale of [false, true]) {
    if (stale) write('PRIVATE_FILE','PRIVATE_EDIT')
    for (const args of [['inspect','--redacted'], ['inspect','--json','--redacted'],
      ['inspect','--redacted','--json'], ['resume','Codex','--redacted'], ['resume','--redacted']]) {
      const result = run(...args)
      assert.equal(result.status, stale ? 2 : 0)
      const output = result.stdout + result.stderr
      assert.doesNotMatch(output, /PRIVATE_/)
      assert.ok(!output.includes(saved.at) && !output.includes(saved.state.head.slice(0,10)))
      if (args.includes('--json')) assert.deepEqual(JSON.parse(result.stdout), {
        version:1, inspectionOnly:true, redacted:true, status:stale ? 'STALE' : 'CURRENT',
        savedEntries:1, changedPaths:stale ? 1 : 0
      })
      if (stale && args[0] === 'resume') assert.equal(result.stdout, '')
    }
  }
})

scenario('reject unknown, duplicate and misplaced options', ({save, run}) => {
  save()
  for (const args of [['inspect','--json','--json'], ['inspect','--full'], ['inspect','Codex'],
    ['resume','Claude','--json'], ['resume','--redacted','--redacted'], ['resume','bad','--redacted'],
    ['explain','--redacted'], ['check','--redacted']]) fails(run(...args))
})

const duringScan = action => [
  'const stat = fs.lstatSync',
  'let fired = false',
  'fs.lstatSync = (path, ...rest) => {',
  '  if (!fired && String(path).endsWith("z.txt")) { fired = true; ' + action + ' }',
  '  return stat(path, ...rest)',
  '}'
].join('\n')

scenario('second edit after the first digest invalidates check, resume and save', ({save, probe, write, note}) => {
  write('game.txt','first')
  write('z.txt','last')
  save()
  const before = note()
  for (const args of [['check'], ['resume'], ['save','new','task'], ['inspect','--json']]) {
    write('game.txt','first')
    const result = probe(duringScan('fs.writeFileSync("game.txt","edited again")'), ...args)
    fails(result)
    assert.match(result.stderr, /changed during/i)
    assert.equal(note(), before)
  }
})

scenario('files arriving or disappearing mid-scan do not yield CURRENT', ({write, save, probe}) => {
  write('z.txt','body')
  save()
  fails(probe(duringScan('fs.writeFileSync("PRIVATE_NEW","new")'), 'explain'))
  fails(probe(duringScan('fs.unlinkSync("z.txt")'), 'check'))
})

scenario('branch and staging changes during a scan abort the operation', ({write, save, probe, note}) => {
  write('game.txt','draft')
  write('z.txt','last')
  save()
  const before = note()
  const branch = probe(duringScan('cp.execFileSync("git", ["checkout","-qb","side"])'), 'check')
  fails(branch)
  assert.match(branch.stderr, /changed during/i)
  const stage = probe(duringScan('cp.execFileSync("git", ["add","game.txt"])'), 'save', 'New', 'Task')
  fails(stage)
  assert.match(stage.stderr, /changed during/i)
  assert.equal(note(), before)
})

scenario('Git overflow has an explicit safe diagnostic', ({probe, save, note}) => {
  save()
  const before = note()
  const result = probe('cp.execFileSync = () => { throw Object.assign(Error("PRIVATE_DETAIL"), {code:"ENOBUFS"}) }',
    'save','new','task')
  fails(result)
  assert.match(result.stderr, /32 MiB/)
  assert.equal(note(), before)
})

scenario('failed temporary writes leave no partial note', ({save, probe, note, cwd}) => {
  save()
  const before = note()
  const result = probe([
    'const write = fs.writeFileSync',
    'fs.writeFileSync = (path, data, options) => {',
    '  write(path, data.slice(0, 15), options)',
    '  throw Error("PRIVATE_WRITE")',
    '}'
  ].join('\n'), 'save','new','task')
  fails(result)
  assert.equal(note(), before)
  assert.deepEqual(readdirSync(join(cwd,'.git')).filter(name => name.startsWith('relaycheck')), ['relaycheck-v1.json'])
})

scenario('symlinks hash the link target name, including dangling links', ({cwd, save, write, run}, t) => {
  const link = join(cwd, 'link')
  try { symlinkSync('.env', link, 'file') }
  catch (error) {
    if (error.code === 'EPERM' || error.code === 'EACCES') return t.skip('File symlinks unavailable')
    throw error
  }
  write('.env','PRIVATE_TARGET')
  save()
  write('.env','PRIVATE_CHANGED')
  assert.equal(run('check').status, 0)
  unlinkSync(link)
  symlinkSync('missing', link, 'file')
  assert.equal(run('check').status, 2)
})

scenario('simulated symbolic links are read as links even without OS symlink privileges', ({write, probe, note}) => {
  write('link','PRIVATE_BODY')
  const link = target => [
    'const stat = fs.lstatSync',
    'const open = fs.openSync',
    'fs.lstatSync = (path, ...rest) => {',
    '  const entry = stat(path, ...rest)',
    '  if (String(path).endsWith("link")) entry.isSymbolicLink = () => true',
    '  return entry',
    '}',
    'fs.openSync = (path, ...rest) => {',
    '  if (String(path).endsWith("link")) throw Error("Unexpected open")',
    '  return open(path, ...rest)',
    '}',
    'fs.readlinkSync = () => Buffer.from(' + JSON.stringify(target) + ')'
  ].join('\n')
  assert.equal(probe(link('PRIVATE_TARGET'), 'save','Goal','Next').status, 0)
  assert.doesNotMatch(note(), /PRIVATE_/)
  assert.equal(probe(link('PRIVATE_TARGET'), 'check').status, 0)
  assert.equal(probe(link('PRIVATE_OTHER'), 'check').status, 2)
})

scenario('a failed file read withholds the note and preserves the original record', ({write, save, note, probe}) => {
  write('game.txt', 'PRIVATE_BODY')
  save()
  const before = note()
  const code = [
    'const open = fs.openSync',
    'fs.openSync = (path, ...rest) => {',
    '  if (String(path).endsWith("game.txt")) throw Object.assign(Error("PRIVATE_ERROR"), {code:"EACCES"})',
    '  return open(path, ...rest)',
    '}'
  ].join('\n')
  fails(probe(code, 'save', 'New', 'Task'))
  fails(probe(code, 'resume'))
  assert.equal(note(), before)
})

scenario('inspection and redacted resume reject missing and malformed notes', ({write, run}) => {
  for (const bad of [null, '{"goal":"PRIVATE_GOAL"}']) {
    if (bad) write('.git/relaycheck-v1.json', bad)
    for (const args of [['inspect'], ['inspect','--json','--redacted'], ['resume','Codex','--redacted']]) {
      fails(run(...args))
    }
  }
})

const blockedLink = "fs.linkSync = () => { throw Object.assign(Error('PRIVATE_LINK'), {code:'EPERM'}) }"
for (const code of ['EPERM','ENOTSUP','EOPNOTSUPP']) {
  scenario('first handoff without hard links: ' + code, ({probe,run,note,write,cwd}) => {
    const r = probe(blockedLink.replace('EPERM',code),'handoff','Claude')
    assert.equal(r.status,0,r.stderr)
    assert.match(r.stdout,/resume Claude/)
    const before = note()
    assert.equal(run('resume','Claude').status,0)
    write('game.txt','changed')
    assert.equal(run('handoff','Claude').status,2)
    assert.equal(note(),before)
    assert.deepEqual(readdirSync(join(cwd,'.git')).filter(n=>n.startsWith('relaycheck')),['relaycheck-v1.json'])
  })
}

scenario('fallback cannot replace a note created during publication', ({probe,note,run}) => {
  const result = probe(`
    fs.linkSync = (tmp, dest) => {
      const other = JSON.parse(fs.readFileSync(tmp))
      other.goal = 'PRIVATE_OTHER'
      fs.writeFileSync(dest, JSON.stringify(other), {flag:'wx'})
      throw Object.assign(Error('denied'), {code:'EPERM'})
    }
  `, 'handoff','Gemini')
  fails(result)
  assert.match(result.stderr,/Retry handoff/)
  assert.equal(JSON.parse(note()).goal,'PRIVATE_OTHER')
  assert.equal(run('check').status,0)
})

scenario('denied writes or unrelated link errors never issue a prompt', ({probe,cwd}) => {
  fails(probe(blockedLink.replace('EPERM','EIO'),'handoff','Codex'))
  fails(probe(blockedLink + `
    const open = fs.openSync
    fs.openSync = (path,...args) => {
      if (String(path).endsWith('relaycheck-v1.json')) throw Object.assign(Error('PRIVATE_WRITE'),{code:'EACCES'})
      return open(path,...args)
    }
  `, 'handoff','Codex'))
  assert.deepEqual(readdirSync(join(cwd,'.git')).filter(n=>n.startsWith('relaycheck')),[])
})

scenario('interrupted fallback fails closed and does not erase a later record', ({probe,run,note}) => {
  const result = probe(blockedLink + `
    const write = fs.writeFileSync
    let count = 0
    fs.writeFileSync = (fd, data) => {
      if (++count === 2) {
        write(fd, data.slice(0,10))
        throw Error('PRIVATE_WRITE')
      }
      write(fd, data)
    }
  `, 'handoff','Codex')
  fails(result)
  const partial = note()
  fails(run('resume'))
  fails(run('handoff','Claude'))
  assert.equal(note(),partial)
})
