import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {mkdtempSync,readFileSync,readdirSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {fixture} from '../fixture.mjs'

const setup = fileURLToPath(new URL('../setup.mjs', import.meta.url))
function session(t) {
  const f=fixture()
  t.after(()=>f.clean())
  const home=mkdtempSync(join(tmpdir(),'relay home ü-'))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  const dir=join(home,'Client test')
  const run=(...args)=>spawnSync(process.execPath,[setup,...args],{cwd:home,env:f.env,encoding:'utf8',timeout:15000})
  return {f,dir,run,home}
}

for (const [client,folder,file] of [['gemini','.gemini','settings.json'],['agy','.agents','mcp_config.json']]) {
  test(client+' setup only configures a new directory and preserves the checkpoint', t=>{
    const {f,dir,run}=session(t)
    f.write('demo.txt','private body')
    assert.equal(f.run('save','PRIVATE','NEXT').status,0)
    const before=f.git('status','--porcelain').toString()
    const result=run(client,f.cwd,dir)
    assert.equal(result.status,0,result.stderr)
    const config=JSON.parse(readFileSync(join(dir,folder,file),'utf8'))
    const server=config.mcpServers.relaycheck
    if (client==='gemini') {
      assert.equal(server.trust,false)
      assert.deepEqual(server.includeTools,['relaycheck_context','relaycheck_status'])
    } else assert.deepEqual(Object.keys(server).sort(),['args','command'])
    assert.equal(server.args.length,2)
    assert.doesNotMatch(JSON.stringify(config)+result.stdout,/--allow-notes|PRIVATE|private body/)
    const messages=[
      {id:1,method:'initialize',params:{protocolVersion:'2025-11-25',clientInfo:{name:'test',version:'1'},capabilities:{}}},
      {method:'notifications/initialized'},
      {id:2,method:'tools/list'},
      {id:3,method:'tools/call',params:{name:'relaycheck_status',arguments:{}}},
      {id:4,method:'tools/call',params:{name:'relaycheck_context',arguments:{}}}
    ]
    const input=messages.map(m=>JSON.stringify({jsonrpc:'2.0',...m})).join('\n')+'\n'
    const probe=spawnSync(server.command,server.args,{cwd:dir,env:f.env,encoding:'utf8',input,timeout:10000})
    assert.equal(probe.status,0,probe.stderr)
    const [,list,status,context]=probe.stdout.trim().split('\n').map(line=>JSON.parse(line))
    assert.deepEqual(list.result.tools.map(t=>t.name),['relaycheck_context','relaycheck_status'])
    assert.equal(JSON.parse(status.result.content[0].text).status,'CURRENT')
    assert.equal(JSON.parse(context.result.content[0].text).counts.untracked,1)
    assert.equal(f.git('status','--porcelain').toString(),before)
  })

  test(client+' existing settings are never replaced', t=>{
    const {f,dir,run}=session(t)
    mkdirSync(join(dir,folder),{recursive:true})
    const path=join(dir,folder,file)
    writeFileSync(path,'original')
    assert.equal(run(client,f.cwd,dir).status,1)
    assert.equal(readFileSync(path,'utf8'),'original')
  })

  test(client+' setup rejects nested output and invalid targets before writing',t=>{
    const {f,dir,run,home}=session(t)
    for(const args of [[client,f.cwd,join(f.cwd,'inside')],[client,home,dir],[client,f.cwd,dir,'--allow-notes'],[client,f.cwd,dir+'$HOME']]){
      const result=run(...args)
      assert.equal(result.status,1)
      assert.equal(result.stdout,'')
    }
    assert.deepEqual(readdirSync(home),[])
    assert.equal(f.git('status','--porcelain').length,0)
  })
}
