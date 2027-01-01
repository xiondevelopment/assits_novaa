import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import init from '../dist/vendor/sql-wasm.js'
import {encodeDatabase,decodeDatabase,NovaDatabase,DB_NAME} from '../dist/database.mjs'
import {sample} from '../dist/model.mjs'
const SQL=await init({wasmBinary:readFileSync('dist/vendor/sql-wasm.wasm')})
function storage(){
 let data=null,link=null
 return {primary:{get:async()=>data,set:async value=>{data=value}},links:{get:async()=>link,set:async value=>{link=value}}}
}
function folder(){
 let data=new Uint8Array(0),permission='granted'
 const handle={getFile:async()=>new Blob([data]),queryPermission:async()=>permission,requestPermission:async()=>permission='granted',createWritable:async()=>{let staged;return {write:async bytes=>{staged=bytes},close:async()=>{data=staged},abort:async()=>{}}}}
 return {name:'Local',getFileHandle:async name=>{assert.equal(name,DB_NAME);return handle},get:()=>data,set:b=>{data=b},pause:()=>{permission='prompt'}}
}
test('all collections survive SQLite migration, queued saves and reopen',async()=>{
 const s=sample(),{primary,links}=storage(),d=new NovaDatabase(SQL,primary,links)
 s.memory.push({id:'a',text:'Morning'});s.chat.push({role:'nova',text:'नमस्ते'})
 await d.load(s);const f=folder();await d.choose(f)
 await Promise.all([d.save({...s,name:'First',_savedAt:s._savedAt+1}),d.save({...s,name:'Final',_savedAt:s._savedAt+2})])
 const state=await new NovaDatabase(SQL,primary,links).load(null)
 assert.equal(state.name,'Final');assert.deepEqual(decodeDatabase(SQL,f.get()),state)
 const db=new SQL.Database(f.get());assert.equal(db.exec('SELECT count(title) FROM tasks')[0].values[0][0],10);db.close()
})
test('permission recovery, external changes and disconnect preserve local files',async()=>{
 const s=sample(),{primary,links}=storage(),d=new NovaDatabase(SQL,primary,links),f=folder()
 await d.load(s);await d.choose(f);f.pause()
 await d.save({...s,name:'Offline',_savedAt:Date.now()+1});assert.equal(d.info.mode,'permission')
 await d.reconnect();assert.equal(decodeDatabase(SQL,f.get()).name,'Offline')
 f.set(encodeDatabase(SQL,{...s,name:'Other'}))
 await d.save({...s,name:'New',_savedAt:Date.now()+2});assert.equal(d.info.mode,'changed')
 assert.equal(decodeDatabase(SQL,f.get()).name,'Other')
 const candidate=await d.reconnect();assert.equal((await d.useExisting(candidate)).name,'Other')
 await d.disconnect();assert.equal(await links.get(),null);assert.ok(f.get().length)
})
test('unrecognized files are never replaced',async()=>{
 const f=folder(),{primary,links}=storage(),d=new NovaDatabase(SQL,primary,links)
 await d.load(sample());const initial=new Uint8Array([4,1,1]);f.set(initial)
 await assert.rejects(()=>d.choose(f));assert.deepEqual(f.get(),initial)
})
