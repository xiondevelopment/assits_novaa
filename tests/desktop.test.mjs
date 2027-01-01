import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { Store, importFile } from '../desktop/store.mjs'
import init from '../dist/vendor/sql-wasm.js'
import { encodeDatabase, decodeDatabase, DB_NAME } from '../dist/database.mjs'
import { sample, newTask } from '../dist/model.mjs'

const SQL=await init({wasmBinary:readFileSync('dist/vendor/sql-wasm.wasm')})
function directory(t) {
  const folder=mkdtempSync(join(tmpdir(),'nova-'))
  t.after(()=>rmSync(folder,{recursive:true,force:true}))
  return folder
}
test('native SQLite persists a web import, metadata and new edits across restarts',t=>{
  const folder=directory(t)
  const state=sample()
  state.memory.push({id:'memory_1',text:'Start work at noon'})
  state.chat.push({role:'nova',text:'नमस्ते'})
  const source=join(folder,'browser.db')
  const bytes=encodeDatabase(SQL,state)
  writeFileSync(source,bytes)
  const store=new Store(folder)
  const before=store.state
  store.save(importFile(source),true)
  const path=join(folder,'copy.db')
  store.snapshot(path)
  const records=readdirSync(store.backups)
  assert.ok(records.some(n=>/^Nova-\d{4}-\d\d-\d\d.db$/.test(n)))
  assert.deepEqual(importFile(join(store.backups,records.find(n=>n.startsWith('Before-')))),before)
  const timer={...state.timer,remaining:95}
  const task=newTask({title:'Check database'})
  store.save({...store.state,timer,tasks:[task]})
  store.close()
  const reopened=new Store(folder)
  const saved=reopened.state
  reopened.close()
  assert.deepEqual(saved,{...state,timer,tasks:[task],_savedAt:saved._savedAt})
  assert.deepEqual(decodeDatabase(SQL,readFileSync(join(folder,DB_NAME))),saved)
  assert.deepEqual(readFileSync(source),Buffer.from(bytes))
  assert.deepEqual({...importFile(path),_savedAt:0},{...state,_savedAt:0})
})
test('a failed write rolls back changes to the entire workspace',t=>{
  const store=new Store(directory(t))
  const old=store.state
  store.db.exec("CREATE TRIGGER fail_insert BEFORE INSERT ON notes BEGIN SELECT RAISE(ABORT,'write failed'); END")
  assert.throws(()=>store.save({...old,name:'Rejected',tasks:[]}),/write failed/)
  store.close()
  assert.deepEqual(importFile(store.file),old)
})
test('external writes block stale saves, invalid imports and existing snapshots are preserved',t=>{
  const folder=directory(t)
  const store=new Store(folder)
  const db=new DatabaseSync(store.file)
  db.exec("UPDATE workspace SET settings=json_set(settings,'$.name','External')")
  db.close()
  assert.throws(()=>store.save(store.state),/outside Nova/)
  assert.equal(importFile(store.file).name,'External')
  const path=join(folder,'bad.db')
  writeFileSync(path,'unrelated')
  assert.throws(()=>importFile(path))
  assert.throws(()=>store.snapshot(path))
  assert.equal(readFileSync(path,'utf8'),'unrelated')
  store.close()
})
test('an unreadable primary is never replaced with samples',t=>{
  const folder=directory(t)
  const path=join(folder,DB_NAME)
  writeFileSync(path,'unrelated')
  assert.throws(()=>new Store(folder))
  assert.equal(readFileSync(path,'utf8'),'unrelated')
})
test('copy to a new private folder and retain the old database',t=>{
  const first=new Store(directory(t))
  first.save({...first.state,name:'Original'})
  const next=new Store(directory(t),first.state)
  first.close()
  next.save({...next.state,name:'New'})
  next.close()
  assert.equal(importFile(first.file).name,'Original')
  assert.equal(importFile(next.file).name,'New')
})
