import {validBackup} from './model.mjs'

// The SQLite file and the offline edition use the same portable format.
export const DB_NAME='Novadabase.db'
export const novaApplication=0x4e4f5641, dbVersion=1
export const records={
 projects:['name','color'],
 tasks:['title','date','time','duration','priority','project','done','repeat','notes'],
 notes:['title','body','project','at','pinned'],
 updates:['text','type','project','at'],
 memory:['text'],
 chat:['role','text']
}
const tables=Object.keys(records)
const limit=64*1024*1024
const validDBState=x=>{
 try{return Boolean(validBackup(x))&&x.tasks.every(t=>typeof t.time==='string'&&typeof t.done==='boolean'&&t.duration>0&&t.duration<=1440)&&x.chat.every(m=>!m.slots||Array.isArray(m.slots))}catch{return false}
}
export const validate=x=>{if(!validDBState(x))throw Error('This workspace contains invalid or incomplete records.');return x}
const scalar=(db,sql)=>db.exec(sql)[0]?.values[0]?.[0]
export function encodeDatabase(SQL,state){
 validate(state)
 const metadata={...state}
 for(const name of tables)delete metadata[name]
 const db=new SQL.Database()
 try{
  db.run('PRAGMA application_id='+novaApplication+'; PRAGMA user_version='+dbVersion+'; BEGIN;')
  db.run('CREATE TABLE workspace(id INTEGER PRIMARY KEY CHECK(id=1), saved_at INTEGER NOT NULL, settings TEXT NOT NULL CHECK(json_valid(settings)))')
  db.run('INSERT INTO workspace VALUES (1,?,?)',[state._savedAt||Date.now(),JSON.stringify(metadata)])
  for(const name of tables){
   const derived=records[name].map(k=>'"'+k+'" GENERATED ALWAYS AS (json_extract(data, \'$.'+k+'\')) VIRTUAL')
   db.run('CREATE TABLE "'+name+'" (position INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, data TEXT NOT NULL CHECK(json_valid(data)), '+derived.join(',')+')')
   const insert=db.prepare('INSERT INTO "'+name+'"(position,id,data) VALUES (?,?,?)')
   try{
    state[name].forEach((row,i)=>insert.run([i,name==='chat'?String(i):row.id,JSON.stringify(row)]))
   }finally{insert.free()}
  }
  db.run('COMMIT')
  const bytes=db.export()
  if(bytes.length>limit)throw Error('Database exceeds 64 MB. Export a backup and reduce the history.')
  return bytes
 }finally{db.close()}
}
export function decodeDatabase(SQL,bytes){
 if(!bytes?.length||bytes.length>limit||new TextDecoder().decode(bytes.subarray(0,16))!=='SQLite format 3\0')throw Error('Select a valid Nova SQLite database under 64 MB.')
 const db=new SQL.Database(bytes)
 try{
  db.run('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF')
  if(scalar(db,'PRAGMA application_id')!==novaApplication||scalar(db,'PRAGMA user_version')!==dbVersion)throw Error('This is not a supported Nova database.')
  const schema=db.exec("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name")[0]?.values.flat()
  if(schema?.join('|')!==['workspace',...tables].sort().join('|')||scalar(db,'PRAGMA quick_check')!=='ok')throw Error('The database is damaged or incompatible.')
  const state=JSON.parse(scalar(db,'SELECT settings FROM workspace WHERE id=1'))
  for(const name of tables){
   state[name]=[]
   const rows=db.prepare('SELECT data FROM "'+name+'" ORDER BY position')
   try{while(rows.step())state[name].push(JSON.parse(rows.get()[0]))}finally{rows.free()}
  }
  return validate(state)
 }finally{db.close()}
}
function novaIDB(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('Novadabase',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('files')
  request.onerror=()=>reject(request.error)
  request.onsuccess=()=>{
   const db=request.result
   resolve((key,...write)=>new Promise((done,fail)=>{
    const tx=db.transaction('files',write.length?'readwrite':'readonly')
    const store=tx.objectStore('files')
    const req=write.length?(write[0]===null?store.delete(key):store.put(write[0],key)):store.get(key)
    tx.oncomplete=()=>done(req.result)
    tx.onabort=()=>fail(tx.error||Error('Database storage is unavailable.'))
   }))
  }
 })
}
const fileFingerprint=async data=>{
 const hash=await crypto.subtle.digest('SHA-256',data)
 return Array.from(new Uint8Array(hash)).map(x=>x.toString(16).padStart(2,'0')).join('')
}
async function bytesOf(handle){
 const f=await handle.getFile()
 if(f.size>limit)throw Error('This database exceeds the 64 MB limit.')
 return new Uint8Array(await f.arrayBuffer())
}
async function writeFile(handle,data,expected=null){
 const out=await handle.createWritable({mode:'exclusive'})
 try{
  if(expected!==null&&await fileFingerprint(await bytesOf(handle))!==expected)throw Error('The database changed while saving. Reconnect to review it.')
  await out.write(data)
  await out.close()
 }catch(e){try{await out.abort()}catch{}throw e}
}
export async function browserDatabase(SQL,store,update){
 const area=store.includes('standalone')?'standalone':'web'
 const idb=await novaIDB().catch(()=>null)
 let primary
 try{
  const root=await navigator.storage.getDirectory()
  const dir=await root.getDirectoryHandle('nova-'+area,{create:true})
  const h=await dir.getFileHandle(DB_NAME,{create:true})
  primary={get:()=>bytesOf(h),set:bytes=>writeFile(h,bytes),kind:'Browser file'}
 }catch{
  if(!idb)throw Error('Local database storage unavailable.')
  primary={get:()=>idb(area+'/'+DB_NAME),set:bytes=>idb(area+'/'+DB_NAME,bytes),kind:'Browser database'}
 }
 let temporary
 const links={get:()=>idb?idb(area+'/link'):temporary,set:link=>idb?idb(area+'/link',link):temporary=link,persistent:!!idb}
 const locked=job=>navigator.locks?.request?navigator.locks.request('nova-db-'+area,job):job()
 return new NovaDatabase(SQL,primary,links,update,locked)
}
export class NovaDatabase{
 constructor(SQL,primary,links,update=()=>{},locked=job=>job()){
  this.SQL=SQL;this.primary=primary;this.links=links;this.update=update;this.locked=locked
  this.tail=Promise.resolve();this.jobs=0
  this.info={mode:'opening',kind:primary.kind,folder:'',saved:0,detail:'',persistent:links.persistent}
 }
 status(change){Object.assign(this.info,change);this.update({...this.info})}
 async run(job){
  this.jobs++
  const run=this.tail.then(()=>this.locked(job))
  this.tail=run.catch(()=>{})
  try{return await run}finally{this.jobs--}
 }
 async load(cached){
  return this.run(async()=>{
   const bytes=await this.primary.get()
   const disk=bytes?.length?decodeDatabase(this.SQL,bytes):null
   const newer=disk&&(!validDBState(cached)||(disk._savedAt||0)>=(cached._savedAt||0))
   const state=newer?disk:validate(cached)
   if(!newer){
    state._savedAt=state._savedAt||Date.now()
    this.bytes=encodeDatabase(this.SQL,state)
    await this.primary.set(this.bytes)
   }else this.bytes=bytes
   this.saved=state._savedAt||Date.now()
   this.status({saved:this.saved,mode:'ready'})
   await this.syncFile()
   return state
  })
 }
 async save(snapshot){
  return this.run(async()=>{
   try{
    this.status({mode:'saving'})
    const current=await this.primary.get()
    if(current?.length&&this.bytes&&!(await fileFingerprint(current)===await fileFingerprint(this.bytes))){
     const previous=decodeDatabase(this.SQL,current)
     if(previous._savedAt>=snapshot._savedAt){
      this.bytes=current;this.saved=previous._savedAt
      this.status({mode:'ready',saved:this.saved});await this.syncFile();return
     }
    }
    const next=encodeDatabase(this.SQL,snapshot)
    await this.primary.set(next)
    this.bytes=next;this.saved=snapshot._savedAt
    this.status({mode:'ready',saved:this.saved,detail:''})
   }catch(e){this.status({mode:'error',detail:'Could not save the local database. Export a backup.'});throw e}
   await this.syncFile()
  })
 }
 async syncFile(){
  try{
   const link=await this.links.get()
   if(!link){this.status({mode:'ready',folder:'',detail:''});return}
   this.status({folder:link.folder})
   if(await link.handle.queryPermission({mode:'readwrite'})!=='granted'){
    this.status({mode:'permission',detail:'Allow access to resume saving to the folder.'});return
   }
   const actual=await fileFingerprint(await bytesOf(link.handle))
   const next=await fileFingerprint(this.bytes)
   if(actual!==link.fingerprint&&actual!==next){
    this.status({mode:'changed',detail:'The file has changed outside this workspace. Automatic file saves are paused.'});return
   }
   if(actual!==next){
    this.status({mode:'saving'})
    await writeFile(link.handle,this.bytes,actual)
   }
   if(link.fingerprint!==next)await this.links.set({...link,fingerprint:next})
   this.status({mode:'linked',detail:''})
  }catch{
   this.status({mode:'paused',detail:'The folder copy could not be updated. Check access and reconnect.'})
  }
 }
 async choose(directory){
  return this.run(async()=>{
   const handle=await directory.getFileHandle(DB_NAME,{create:true})
   const file=await bytesOf(handle), fingerprint=await fileFingerprint(file)
   const link={handle,folder:directory.name,fingerprint}
   if(file.length&&fingerprint!==await fileFingerprint(this.bytes)){
    const state=decodeDatabase(this.SQL,file)
    return {link,state,file}
   }
   if(!file.length)await writeFile(handle,this.bytes,fingerprint)
   link.fingerprint=await fileFingerprint(this.bytes)
   await this.links.set(link)
   this.status({mode:'linked',folder:link.folder,detail:''})
   return null
  })
 }
 async reconnect(){
  const link=await this.links.get()
  if(!link)throw Error('Choose a folder to connect it.')
  if(await link.handle.requestPermission({mode:'readwrite'})!=='granted')throw Error('Folder permission was not granted.')
  return this.run(async()=>{
   const file=await bytesOf(link.handle), fingerprint=await fileFingerprint(file)
   if(fingerprint!==link.fingerprint&&fingerprint!==await fileFingerprint(this.bytes)){
    return {link:{...link,fingerprint},state:decodeDatabase(this.SQL,file),file}
   }
   await this.syncFile()
   return null
  })
 }
 async useExisting(candidate){
  return this.run(async()=>{
   const {link,file,state}=candidate
   if(await fileFingerprint(await bytesOf(link.handle))!==link.fingerprint)throw Error('The file changed again. Select it again to review.')
   await this.primary.set(file)
   try{await this.links.set(link)}catch(e){await this.primary.set(this.bytes);throw e}
   this.bytes=file;this.saved=state._savedAt||Date.now()
   this.status({mode:'linked',saved:this.saved,folder:link.folder,detail:''})
   return state
  })
 }
 async disconnect(){return this.run(async()=>{await this.links.set(null);this.status({mode:'ready',folder:'',detail:''})})}
}

