import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, realpathSync} from 'node:fs'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {fixture} from '../fixture.mjs'

test('help uses the installed name and separates source checkout usage', t => {
  const f = fixture()
  t.after(f.clean)
  const help = f.run('--help')
  assert.match(help.stdout, /handofflatch context --redacted/)
  assert.match(help.stdout, /Source checkout/)
  assert.match(f.run('oops').stderr, /handofflatch resume/)
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)))
  assert.equal(f.run('--version').stdout.trim(), pkg.version)
})

test('the installed demo leaves the calling project and saved note alone', t => {
  const f = fixture()
  t.after(f.clean)
  assert.equal(f.run('save', 'PRIVATE_GOAL', 'PRIVATE_NEXT').status, 0)
  const file = join(f.cwd, '.git', 'relaycheck-v1.json')
  const before = readFileSync(file)
  const demo = f.run('--demo')
  assert.equal(demo.status, 0, demo.stderr)
  assert.match(demo.stdout, /CURRENT[\s\S]*STALE[\s\S]*CURRENT/)
  assert.doesNotMatch(demo.stdout, /PRIVATE_GOAL/)
  assert.deepEqual(readFileSync(file), before)
  assert.equal(f.run('check').status, 0)
  assert.equal(f.run('--demo', '--json').status, 1)
})

test('the generated Claude configuration starts only two read-only tools and checks real drift', t => {
  const f = fixture()
  t.after(f.clean)
  f.write('game.txt', 'two')
  assert.equal(f.run('save', 'PRIVATE_GOAL', 'PRIVATE_NEXT').status, 0)
  const result = f.run('mcp-config')
  assert.equal(result.status, 0, result.stderr)
  assert.doesNotMatch(result.stdout, /PRIVATE_|--allow-notes/)
  const {mcpServers} = JSON.parse(result.stdout)
  assert.deepEqual(Object.keys(mcpServers), ['relaycheck'])
  const {command, args} = mcpServers.relaycheck
  assert.equal(command, process.execPath)
  assert.equal(args.length, 2)
  assert.equal(realpathSync.native(args[1]), realpathSync.native(f.cwd))
  const input = [
    {id:1,method:'initialize',params:{protocolVersion:'2025-11-25',clientInfo:{name:'fixture',version:'1'},capabilities:{}}},
    {method:'notifications/initialized'}, {id:2,method:'tools/list'},
    {id:3,method:'tools/call',params:{name:'relaycheck_status',arguments:{}}}
  ].map(m=>JSON.stringify({jsonrpc:'2.0',...m})).join('\n')+'\n'
  for (const state of ['CURRENT', 'STALE']) {
    if (state === 'STALE') f.write('game.txt','three')
    const r = spawnSync(command, args, {cwd:f.cwd,env:f.env,input,encoding:'utf8',timeout:15000})
    assert.equal(r.status, 0, r.stderr)
    assert.doesNotMatch(r.stdout, /PRIVATE_/)
    const [,list,reply] = r.stdout.trim().split('\n').map(line=>JSON.parse(line))
    assert.deepEqual(list.result.tools.map(t=>t.name), ['relaycheck_context','relaycheck_status'])
    assert.equal(JSON.parse(reply.result.content[0].text).status,state)
  }
  assert.equal(f.run('mcp-config','--allow-notes').status, 1)
})
