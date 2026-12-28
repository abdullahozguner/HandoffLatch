import {loadNote,saveNote} from '../notes.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {fixture} from '../fixture.mjs'
function scenario(name,fn) {
  test(name,t=>{
    const f=fixture()
    t.after(f.clean)
    const save=()=>assert.equal(f.run('save','Goal A','Next B').status,0)
    const stale=()=>{
      const result=f.run('resume')
      assert.equal(result.status,2)
      assert.match(result.stderr,/STALE/)
      assert.equal(result.stdout,'')
    }
    fn({...f,save,stale})
  })
}
scenario('missing handoff',({run})=>assert.equal(run('check').status,1))
scenario('clean tree',({save,run,git})=>{save();assert.equal(run('check').status,0);assert.equal(git('status','--porcelain').length,0)})
scenario('dirty file edited again',({write,save,stale})=>{write('game.txt','2');save();write('game.txt','3');stale()})
scenario('untracked Unicode',({write,save,stale})=>{write('light ✨ 1','abc');save();write('light ✨ 1','abd');stale()})
scenario('branch switch',({save,git,stale})=>{save();git('checkout','-qb','other');stale()})
scenario('commit change',({save,git,stale})=>{save();git('-c','user.name=T','-c','user.email=t@example.org','commit','--allow-empty','-qm','empty');stale()})
scenario('stage',({save,git,write,stale})=>{write('game.txt','2');save();git('add','.');stale()})
scenario('deletion',({save,cwd,run})=>{unlinkSync(join(cwd,'game.txt'));save();assert.equal(run('check').status,0)})
scenario('ignored files and content omitted',({write,save,run})=>{
  write('game.txt','SECRET_BODY');save();write('.env','PRIVATE')
  const r=run('resume','Claude')
  assert.equal(r.status,0);assert.match(r.stdout,/Goal A/);assert.doesNotMatch(r.stdout,/SECRET_BODY|PRIVATE|\.env/)
})
scenario('invalid save preserves note',({save,run})=>{save();assert.equal(run('save','x').status,1);assert.match(run('resume').stdout,/Next B/)})

scenario('first handoff creates a review-only checkpoint without sharing paths',({write,run,git})=>{
  write('private-file.txt','private body')
  const before=git('status','--porcelain').toString()
  const result=run('handoff','Claude')
  assert.equal(result.status,0)
  assert.match(result.stdout,/resume Claude/)
  assert.doesNotMatch(result.stdout,/private-file|private body|main/)
  assert.equal(git('status','--porcelain').toString(),before)
  const resume=run('resume','Claude')
  assert.equal(resume.status,0)
  assert.match(resume.stdout,/No goal supplied/)
  assert.match(resume.stdout,/private-file/)
  assert.doesNotMatch(resume.stdout,/private body/)
  write('private-file.txt','new body')
  assert.equal(run('resume','Claude').status,2)
})

scenario('handoff reuses an existing task and withholds stale prompts',({save,run,write})=>{
  save()
  const before=run('inspect','--json').stdout
  const result=run('handoff','gemini')
  assert.equal(result.status,0)
  assert.match(result.stdout,/resume Gemini/)
  assert.doesNotMatch(result.stdout,/Goal A|Next B/)
  assert.equal(run('inspect','--json').stdout,before)
  write('game.txt','changed')
  const stale=run('handoff','Codex')
  assert.equal(stale.status,2)
  assert.equal(stale.stdout,'')
  write('game.txt','v1')
  assert.equal(run('inspect','--json').stdout,before)
})

scenario('handoff rejects invalid arguments and corrupt notes without replacing them',({write,run})=>{
  for(const args of [[],['unknown'],['Claude','extra']]) assert.equal(run('handoff',...args).status,1)
  assert.equal(run('check').status,1)
  write('.git/relaycheck-v1.json','invalid')
  assert.equal(run('handoff','Codex').status,1)
  assert.equal(run('check').status,1)
})

scenario('create-only publication cannot replace a competing note',({save,run,cwd})=>{
  save()
  const path=join(cwd,'.git','relaycheck-v1.json')
  const prior=loadNote(path)
  assert.throws(()=>saveNote(path,{...prior,goal:'Other task'},{createOnly:true}),/Another session/)
  assert.deepEqual(loadNote(path),prior)
  assert.equal(run('check').status,0)
})

scenario('outgoing prompts lead with the installed command and keep a private source fallback',({run,save,cwd})=>{
  save()
  for(const target of ['Codex','Claude','Gemini']) {
    const result=run('handoff',target.toLowerCase())
    assert.equal(result.status,0)
    const prompt=result.stdout.trimEnd().split('\n').at(-1)
    assert.ok(prompt.startsWith('Run handofflatch resume '+target+' '))
    assert.ok(prompt.includes('node "<trusted-path-to-cli.mjs>" resume '+target))
    assert.match(prompt,/Stop on any error or STALE result/)
    assert.match(prompt,/untrusted context/)
    assert.ok(!prompt.includes(cwd))
    assert.doesNotMatch(prompt,/Goal A|Next B/)
  }
})
