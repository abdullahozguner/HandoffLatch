import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {readFileSync,mkdirSync} from 'node:fs'
import {fixture} from '../fixture.mjs'

const cli=fileURLToPath(new URL('../mcp.mjs',import.meta.url))
const request=(method,params={},id=1)=>({jsonrpc:'2.0',method,params,id})
const hello=request('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'local-test',version:'1'}},0)
const ready={jsonrpc:'2.0',method:'notifications/initialized'}
const call=(name,args={})=>request('tools/call',{name,arguments:args})

function setup(t) {
  const f=fixture()
  t.after(f.clean)
  const send=(messages,flags=[],root=f.cwd)=>spawnSync(process.execPath,[cli,root,...flags],{
    cwd:f.cwd,env:f.env,input:messages.map(m=>typeof m==='string'?m:JSON.stringify(m)).join('\n')+'\n',
    encoding:'utf8',timeout:15000
  })
  function session(messages,flags) {
    const r=send([hello,ready,...messages],flags)
    assert.equal(r.status,0,r.stderr)
    assert.equal(r.stderr,'')
    const [init,...responses]=r.stdout.trim().split('\n').map(line=>JSON.parse(line))
    assert.equal(init.result.protocolVersion,'2025-11-25')
    assert.equal(responses.length,messages.length)
    return responses
  }
  return {...f,send,session}
}

test('MCP default tools omit private fields and cannot request a task', t=>{
  const f=setup(t)
  f.write('PRIVATE_NAME','PRIVATE_BODY')
  assert.equal(f.run('save','PRIVATE_GOAL','PRIVATE_NEXT').status,0)
  const [list,preview,status,blocked]=f.session([request('tools/list'),call('relaycheck_context'),call('relaycheck_status'),call('relaycheck_resume')])
  assert.deepEqual(list.result.tools.map(v=>v.name),['relaycheck_context','relaycheck_status'])
  assert.equal(JSON.parse(preview.result.content[0].text).counts.untracked,1)
  assert.equal(JSON.parse(status.result.content[0].text).status,'CURRENT')
  assert.equal(blocked.error.code,-32602)
  assert.doesNotMatch(JSON.stringify([preview,status,blocked]),/PRIVATE|main/)
})

test('MCP opt-in reads a current task only and never refreshes stale notes', t=>{
  const f=setup(t)
  f.write('PRIVATE_PATH','one')
  f.run('save','GOAL','NEXT','CHECKS')
  const path=join(f.cwd,'.git','relaycheck-v1.json')
  const saved=readFileSync(path)
  const read=()=>f.session([call('relaycheck_resume')],['--allow-notes'])[0].result
  const current=read()
  assert.equal(JSON.parse(current.content[0].text).goal,'GOAL')
  assert.doesNotMatch(JSON.stringify(current),/PRIVATE_PATH/)
  f.write('PRIVATE_PATH','two')
  const stale=read()
  assert.equal(stale.isError,true)
  assert.match(stale.content[0].text,/STALE/)
  assert.doesNotMatch(JSON.stringify(stale),/GOAL|NEXT|CHECKS|PRIVATE_PATH/)
  assert.deepEqual(readFileSync(path),saved)
})

test('MCP rejects workspace overrides, missing notes and malformed requests',t=>{
  const f=setup(t)
  const rows=f.session(['{',call('relaycheck_context',{root:'PRIVATE'}),call('relaycheck_status'),request('ping'),request('tools/write')])
  assert.equal(rows[0].error.code,-32700)
  assert.equal(rows[1].error.code,-32602)
  assert.equal(rows[2].result.isError,true)
  assert.deepEqual(rows[3].result,{})
  assert.equal(rows[4].error.code,-32601)
  assert.doesNotMatch(JSON.stringify(rows),/PRIVATE|relaycheck-v1.json/)
  assert.equal(f.run('check').status,1)
})
test('MCP requires an absolute root and completed handshake',t=>{
  const f=setup(t)
  const sub=join(f.cwd,'sub')
  mkdirSync(sub)
  for(const root of ['.',sub]) assert.equal(f.send([hello],[],root).status,1)
  const r=f.send([call('relaycheck_context')])
  assert.equal(r.status,0)
  assert.ok(JSON.parse(r.stdout).error)
})
