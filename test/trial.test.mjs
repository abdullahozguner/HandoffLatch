import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn, spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {once} from 'node:events'
import {mkdtempSync, readdirSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const script = fileURLToPath(new URL('../pilot.mjs', import.meta.url))
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'trial-'))
  t.after(() => rmSync(dir, {recursive:true, force:true}))
  return {dir, env:{...process.env, TEMP:dir, TMP:dir, TMPDIR:dir}}
}
test('pilot gives a short missing Git diagnostic', t => {
  const {dir, env} = setup(t)
  for (const k of Object.keys(env)) if (k.toLowerCase() === 'path') delete env[k]
  env.PATH = dir
  const r = spawnSync(process.execPath,[script],{env, cwd:dir, input:'', encoding:'utf8'})
  assert.equal(r.status,1)
  assert.match(r.stderr,/Git is required/)
  assert.ok(!r.stderr.includes(dir))
  assert.deepEqual(readdirSync(dir),[])
})

for (const action of ['quit','eof','complete']) {
  test('pilot interactive ' + action, {timeout:30000}, async t => {
    const {dir,env} = setup(t)
    const child = spawn(process.execPath,[script,'2'],{env,cwd:dir})
    t.after(()=>{if (child.exitCode === null) child.kill()})
    let out='', pending='', invalid=true, empty=true
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', chunk => {
      pending += chunk
      out += chunk
      let answer
      if (pending.includes('Press Enter when ready.')) {
        empty &&= readdirSync(dir).length === 0
        if (action === 'eof') { child.stdin.end(); pending=''; return }
        answer = action === 'quit' ? 'q' : ''
      } else if (pending.includes('stop and review [s]?')) {
        empty &&= readdirSync(dir).length === 0
        answer = invalid ? 'bad' : ' R '
        invalid = false
      } else if (pending.includes('unsure [u]')) answer = 'c'
      else if (pending.includes('other [o]')) answer = 'n'
      if (answer !== undefined) {
        pending=''
        child.stdin.write(answer+'\n')
      }
    })
    const [code] = await once(child,'close')
    assert.equal(code,action === 'complete' ? 0 : 130)
    assert.ok(empty)
    assert.deepEqual(readdirSync(dir),[])
    const lines = out.split(/\r?\n/).filter(s=>s.startsWith('{"pilot":'))
    if (action !== 'complete') return assert.equal(lines.length,0)
    assert.equal(lines.length,1)
    assert.doesNotMatch(out,/diff --git/)
    assert.equal(out.match(/Saved game.txt:/g)?.length,4)
    assert.equal(out.match(/Current game.txt:/g)?.length,4)
    const result=JSON.parse(lines[0])
    assert.equal(result.pilot,2)
    assert.equal(result.prefer,'RelayCheck')
    assert.equal(result.rows.length,4)
    assert.deepEqual(result.rows.map(r=>r.retries),[1,0,0,0])
    for (const row of result.rows) {
      assert.equal(row.correct,!row.changed)
      assert.ok(row.ms>=0)
    }
  })
}

// A pipe normally lets the process exit even when the parent keeps stdin open.
// Model a console handle that stays referenced after readline closes. The
// preload is scoped to the pilot child, never inherited by Git or the CLI.
const heldConsole = 'data:text/javascript,' + encodeURIComponent(`
  process.stdin.isTTY = true
  process.stdin.setRawMode = () => process.stdin
  process.stdout.isTTY = true
  setInterval(() => {}, 60000)
`)

for (const [scenario, expected] of [['quit',130], ['ctrl-c',130], ['missing-git',1], ['complete',0]]) {
  test('held console exits without a second Enter: ' + scenario, {timeout:30000}, async t => {
    const {dir, env} = setup(t)
    if (scenario === 'missing-git') {
      for (const key of Object.keys(env)) if (key.toLowerCase() === 'path') delete env[key]
      env.PATH = dir
    }
    const child = spawn(process.execPath, ['--import',heldConsole,script,'1'], {env,cwd:dir})
    let output='', pending='', errors='', deadline, timedOut=false
    function expectExit() {
      if (deadline) return
      deadline = setTimeout(() => {
        timedOut = true
        child.kill('SIGKILL')
      }, 3000)
    }
    t.after(() => {
      clearTimeout(deadline)
      if (child.exitCode === null) child.kill('SIGKILL')
    })
    child.stderr.on('data', chunk => {
      errors += chunk
      if (errors.includes('Git is required')) expectExit()
    })
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', chunk => {
      output += chunk
      pending += chunk
      if (deadline) return
      let reply
      if (pending.includes('Press Enter when ready.')) {
        reply = scenario === 'quit' ? 'q\r' : scenario === 'ctrl-c' ? '\x03' : '\r'
        if (scenario !== 'complete') expectExit()
      } else if (pending.includes('stop and review [s]?')) reply = 'r\r'
      else if (pending.includes('unsure [u]')) reply = 'u\r'
      else if (pending.includes('other [o]')) {
        reply = 'n\r'
        expectExit()
      }
      if (reply !== undefined) {
        pending = ''
        child.stdin.write(reply)
      }
    })
    const [code] = await once(child,'close')
    clearTimeout(deadline)
    assert.equal(timedOut,false,'pilot stayed alive after final input or diagnostic')
    assert.equal(code,expected)
    assert.deepEqual(readdirSync(dir),[])
    const lines = output.split(/\r?\n/).filter(line => line.startsWith('{"pilot":'))
    assert.equal(lines.length,expected === 0 ? 1 : 0)
    if (expected === 0) assert.equal(JSON.parse(lines[0]).rows.length,4)
    if (expected === 130) assert.match(output,/Stopped\. No result saved\./)
    if (expected === 1) assert.match(errors,/Git is required/)
  })
}
