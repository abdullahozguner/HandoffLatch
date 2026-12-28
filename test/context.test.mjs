import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from '../fixture.mjs'

function setup(t) {
  const f=fixture()
  t.after(f.clean)
  const context=(...args)=>{
    const result=f.run('context','--json',...args)
    assert.equal(result.status,0,result.stderr)
    return JSON.parse(result.stdout)
  }
  return {...f,context}
}

test('context needs no saved note and leaves Git and the checkpoint untouched', t=>{
  const {git,run,context}=setup(t)
  const view=context()
  assert.equal(view.version,1)
  assert.equal(view.scope,'workspace-only')
  assert.equal(view.counts.paths,0)
  assert.equal(view.branch,'main')
  assert.equal(view.head,git('rev-parse','HEAD').toString().slice(0,10))
  assert.deepEqual(view.entries,[])
  assert.match(run('context').stdout,/No Git changes/)
  assert.equal(run('check').status,1)
  assert.equal(git('status','--porcelain').length,0)
})

test('mixed changes count each path once and retain both columns', t=>{
  const {git,write,context,run}=setup(t)
  write('game.txt','staged')
  git('add','game.txt')
  write('game.txt','private bytes')
  write('new file.txt','never copied')
  write('.env','ignored')
  const view=context()
  assert.deepEqual(view.counts,{paths:2,staged:1,unstaged:1,untracked:1,conflicted:0})
  assert.doesNotMatch(JSON.stringify(view),/private bytes|never copied|\.env/)
  assert.match(run('context').stdout,/git diff --cached/)
  assert.equal(run('save','private goal','private next').status,0)
  assert.match(run('resume','Claude').stdout,/"workspace"/)
  assert.doesNotMatch(run('resume','Claude','--redacted').stdout,/game.txt|private goal|workspace/)
})

test('staged deletion with an untracked replacement has one path', t=>{
  const {git,write,context}=setup(t)
  git('rm','game.txt')
  write('game.txt','replacement')
  const view=context()
  assert.deepEqual(view.counts,{paths:1,staged:1,unstaged:0,untracked:1,conflicted:0})
  assert.equal(view.entries.length,2)
})

test('context never exposes or refreshes a stale task', t=>{
  const {write,run,context}=setup(t)
  run('save','SECRET_GOAL','SECRET_NEXT')
  write('private.txt','SECRET_FILE')
  const view=context('--redacted')
  assert.deepEqual(Object.keys(view).sort(),['counts','redacted','scope','version'])
  assert.doesNotMatch(JSON.stringify(view)+run('context','--redacted').stdout,/private.txt|SECRET|main/)
  assert.doesNotMatch(run('context').stdout,/SECRET|CURRENT/)
  assert.equal(run('handoff','Codex').status,2)
  const r=run('resume')
  assert.equal(r.status,2)
  assert.equal(r.stdout,'')
})

test('context caps output, counts all paths and rejects stray flags', t=>{
  const {write,context,run}=setup(t)
  for(let i=0;i<28;i++) write('item'+i,'x')
  const view=context()
  assert.equal(view.entries.length,25)
  assert.equal(view.omitted,3)
  assert.equal(view.counts.paths,28)
  for(const args of [['--json','--json'],['--extra'],['--redacted','--redacted']]){
    const r=run('context',...args)
    assert.equal(r.status,1)
    assert.equal(r.stdout,'')
  }
})

test('conflicts are separate, control characters are escaped and digests are excluded',async ()=>{
  const {contextView}=await import('../context.mjs')
  const state={branch:'topic',head:'abcdef123456',files:[['line\n\x1b[31m','UU','hidden-digest']]}
  const text=contextView(state,false,false)
  assert.doesNotMatch(text,/\x1b|hidden-digest/)
  assert.match(text,/conflicts/)
  const data=JSON.parse(contextView(state,false,true))
  assert.deepEqual(data.counts,{paths:1,staged:0,unstaged:0,untracked:0,conflicted:1})
  assert.equal(data.entries[0].path,state.files[0][0])
})
