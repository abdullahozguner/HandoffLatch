import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync, readdirSync, statSync, unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {fixture} from '../fixture.mjs'

const notePath = '.git/relaycheck-v1.json'
const digest = text => createHash('sha256').update(text).digest('hex')
const fresh = {version:1, status:'CURRENT', branch:null, head:null, indexChanged:false, paths:[]}
function scenario(name, fn) {
  test(name, t => {
    const f = fixture()
    t.after(f.clean)
    const save = () => assert.equal(f.run('save','PRIVATE_GOAL','PRIVATE_NEXT','PRIVATE_CHECK').status, 0)
    const explain = (code = 2, ...flags) => {
      const result = f.run('explain', ...flags)
      assert.equal(result.status, code)
      assert.equal(result.stderr, '')
      assert.doesNotMatch(result.stdout, /PRIVATE_|[a-f0-9]{40}/)
      return result.stdout
    }
    const report = code => JSON.parse(explain(code, '--json'))
    const readNote = () => JSON.parse(readFileSync(join(f.cwd, notePath), 'utf8'))
    fn({...f, save, explain, report, readNote})
  })
}

scenario('current v1 snapshot is read-only, including the index', ({cwd, git, write, report, explain, run}) => {
  // Match the original writer without calling the new save implementation.
  write('game.txt', 'PRIVATE_BODY')
  const state = {
    branch:'main', head:git('rev-parse','HEAD').toString().trim(),
    index:digest(git('ls-files','--stage','-z')), files:[['game.txt',' M',digest('PRIVATE_BODY')]]
  }
  write(notePath, JSON.stringify({version:1, at:'2025-01-01T00:00:00.000Z',
    goal:'PRIVATE_GOAL', next:'PRIVATE_NEXT', checks:'Unverified', state}))
  const metadata = () => [notePath, '.git/index'].map(file => {
    const path = join(cwd, file)
    return [statSync(path).mtimeMs, digest(readFileSync(path))]
  }).concat([readdirSync(join(cwd,'.git'))])
  const before = metadata()
  assert.deepEqual(report(0), fresh)
  assert.match(explain(0), /^CURRENT/)
  write('game.txt', 'PRIVATE_EDIT')
  assert.equal(report().status, 'STALE')
  assert.match(explain(), /^STALE/)
  assert.deepEqual(metadata(), before)
  assert.equal(run('check').status, 2)
  assert.equal(run('resume').stdout, '')
})

scenario('branch and commit changes have separate old and new values', ({save, git, report, explain}) => {
  save()
  const shortHead = () => git('rev-parse','HEAD').toString().slice(0,10)
  const before = shortHead()
  git('checkout','-qb','topic/x')
  const branch = {before:'main', after:'topic/x'}
  assert.deepEqual(report(), {...fresh, status:'STALE', branch})
  assert.match(explain(), /Branch: "main" -> "topic\/x"/)
  git('-c','user.name=T','-c','user.email=t@example.org','commit','--allow-empty','-qm','PRIVATE_MESSAGE')
  const after = shortHead()
  assert.deepEqual(report(), {...fresh, status:'STALE', branch, head:{before,after}})
  assert.ok(explain().includes('HEAD: '+before+' -> '+after))
})

scenario('staging and second edit with the same status are distinct', ({write, save, git, report, explain}) => {
  write('game.txt','PRIVATE_FIRST')
  save()
  write('game.txt','PRIVATE_AGAIN')
  const update = {path:'game.txt', change:'updated', before:[' M'], after:[' M']}
  assert.deepEqual(report(), {...fresh, status:'STALE', paths:[update]})
  assert.match(explain(), /updated.*game\.txt.*content changed/i)
  git('add','game.txt')
  assert.deepEqual(report(), {...fresh, status:'STALE', indexChanged:true, paths:[{...update, after:['M ']}]})
  assert.match(explain(), /Index: changed/)
})

scenario('staged content changes beneath identical worktree bytes are index-only', ({write, git, save, report}) => {
  write('game.txt','stage one')
  git('add','game.txt')
  write('game.txt','worktree')
  save()
  write('game.txt','stage two')
  git('add','game.txt')
  write('game.txt','worktree')
  assert.deepEqual(report(), {...fresh, status:'STALE', indexChanged:true})
})

scenario('added, updated and removed refer to dirty paths, including deletion and cleanup', ({write, save, cwd, report, explain}) => {
  write('game.txt','dirty')
  write('temp','PRIVATE_OLD')
  save()
  unlinkSync(join(cwd,'game.txt'))
  unlinkSync(join(cwd,'temp'))
  write('new file','PRIVATE_BODY')
  assert.deepEqual(report().paths, [
    {path:'game.txt', change:'updated', before:[' M'], after:[' D']},
    {path:'new file', change:'added', before:[], after:['??']},
    {path:'temp', change:'removed', before:['??'], after:[]}
  ])
  save()
  write('game.txt','v1')
  assert.deepEqual(report().paths, [{path:'game.txt', change:'removed', before:[' D'], after:[]}])
  assert.match(explain(), /removed.*may now be clean/i)
})

scenario('staged deletion overlapping an untracked replacement keeps both rows', ({git, save, write, report, run, readNote}) => {
  git('rm','--cached','game.txt')
  save()
  assert.deepEqual(report(0), fresh)
  const note = readNote()
  note.state.files.reverse()
  write(notePath, JSON.stringify(note))
  assert.equal(run('check').status, 0)
  write('game.txt','PRIVATE_NEW')
  const pair = ['D ','??']
  assert.deepEqual(report().paths, [{path:'game.txt', change:'updated', before:pair, after:pair}])
  assert.equal(run('resume').status, 2)
})

scenario('unusual paths and branch names stay data, including Unicode controls', ({git, save, write, explain, run}) => {
  save()
  const name = '- $() \u009b\u202e✨.txt'
  write(name, 'PRIVATE_DATA')
  git('checkout','-qb','b\u202er')
  for (const output of [explain(), explain(2,'--json')]) {
    assert.doesNotMatch(output, /[\u009b\u202e]/)
    assert.match(output, /\\u202e/i)
  }
  assert.equal(JSON.parse(explain(2,'--json')).paths[0].path, name)
  save()
  assert.doesNotMatch(run('resume').stdout, /[\u009b\u202e]/)
})

scenario('text limits the sorted union to 20, JSON includes all entries', ({write, save, explain, report}) => {
  save()
  const names = ['a','Z','zz', ...Array.from({length:20}, (_, i) => 'item-'+i)]
  for (const name of names) write(name, 'PRIVATE_FILE')
  names.sort()
  assert.deepEqual(report().paths.map(entry => entry.path), names)
  const output = explain()
  const shown = output.split('\n').filter(line => line.includes('added '))
  assert.equal(shown.length, 20)
  shown.forEach((line, i) => assert.ok(line.includes('"'+names[i]+'"')))
  assert.match(output, /3 more/)
})

scenario('v1 paths with tabs, newlines, quotes and escape codes round-trip safely', ({write, save, readNote, report, explain}) => {
  save()
  // These filenames cannot be created on Windows. Simulate a saved POSIX path.
  const path = 'line\nbreak\t"quoted"\x1b[31m'
  const note = readNote()
  note.state.files.push([path,'??',digest('PRIVATE_BYTES')])
  write(notePath, JSON.stringify(note))
  const output = explain()
  assert.doesNotMatch(output, /[\t\x1b]/)
  assert.ok(output.includes(JSON.stringify(path)))
  assert.deepEqual(report().paths, [{path, change:'removed', before:['??'], after:[]}])
})

scenario('clean and staged deletion reports do not reveal hashes', ({cwd, git, save, report, explain, run}) => {
  save()
  assert.deepEqual(report(0), fresh)
  unlinkSync(join(cwd,'game.txt'))
  git('add','-u')
  assert.deepEqual(report(), {...fresh, status:'STALE', indexChanged:true,
    paths:[{path:'game.txt', change:'added', before:[], after:['D ']}]})
  assert.match(explain(), /added "game.txt"/)
  save()
  assert.equal(run('check').status, 0)
  assert.deepEqual(report(0), fresh)
})

scenario('temporary repositories ignore user Git settings', ({cwd, write}) => {
  write('.git/user-config', '[relaycheck]\n environment = inherited\n')
  const original = process.env.GIT_CONFIG_GLOBAL
  process.env.GIT_CONFIG_GLOBAL = join(cwd, '.git/user-config')
  try {
    const isolated = fixture()
    try {
      assert.equal(isolated.git('config','--default','isolated','--get','relaycheck.environment').toString().trim(), 'isolated')
    } finally { isolated.clean() }
  } finally {
    if (original === undefined) delete process.env.GIT_CONFIG_GLOBAL
    else process.env.GIT_CONFIG_GLOBAL = original
  }
})

scenario('invalid UTF-8 or JSON cannot expose stored data or yield a report', ({write, save, readNote, run}) => {
  save()
  const note = JSON.stringify(readNote())
  const broken = Buffer.from(note)
  broken[broken.indexOf('PRIVATE_GOAL')] = 255
  for (const data of [broken, note.slice(0,-1)]) {
    write(notePath, data)
    const result = run('explain','--json')
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
    assert.doesNotMatch(result.stderr, /PRIVATE_/)
  }
})

scenario('invalid arguments and missing notes have no report', ({run, save}) => {
  assert.equal(run('explain','--json').status, 1)
  save()
  for (const args of [['explain','--full'], ['explain','--json','--json'], ['explain','--json','extra'],
    ['check','--json'], ['resume','--json'], ['--help','--json']]) {
    const result = run(...args)
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
    assert.doesNotMatch(result.stderr, /PRIVATE_/)
  }
})

scenario('malformed records fail closed without echoing any field', ({run, save, write, readNote}) => {
  write('game.txt','PRIVATE_BODY')
  save()
  const note = readNote()
  const dirty = files => ({...note, state:{...note.state, files}})
  const row = note.state.files[0]
  for (const bad of [null, {...note,version:2}, {...note,at:'PRIVATE_DATE\n'}, {...note,goal:42},
    {...note,checks:null}, {...note,state:{...note.state,branch:'PRIVATE_BRANCH\n'}},
    {...note,state:{...note.state,head:'PRIVATE_HEAD'}}, {...note,state:{...note.state,index:'bad'}},
    dirty([null]), dirty([row,row]), dirty([row.slice(0,2)]), dirty([['../outside',' M',row[2]]]),
    dirty([['a','!!',row[2]]]), dirty([['a',' M','deleted']]), dirty([['a',' D',row[2]]]),
    dirty([['a','??','PRIVATE_DIGEST']])]) {
    write(notePath, JSON.stringify(bad))
    const result = run('explain','--json')
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
    assert.doesNotMatch(result.stderr, /PRIVATE_|TypeError|[a-f0-9]{40}/)
  }
  write(notePath, JSON.stringify({...note,at:'PRIVATE_DATE'}))
  for (const cmd of ['check','resume','explain']) {
    const result = run(cmd)
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
    assert.doesNotMatch(result.stderr, /PRIVATE_/)
  }
})
