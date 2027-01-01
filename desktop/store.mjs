import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, statSync, readdirSync, unlinkSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { DB_NAME, records, validate, novaApplication, dbVersion } from '../dist/database.mjs'
import { sample, key } from '../dist/model.mjs'

const tables = Object.keys(records)
const maxBytes = 64 * 1024 * 1024
const scalar = (db, sql) => Object.values(db.prepare(sql).get() ?? {})[0]
function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    fn()
    db.exec('COMMIT')
  } catch (err) {
    if (db.isTransaction) db.exec('ROLLBACK')
    throw err
  }
}
function createSchema(db) {
  db.exec(`PRAGMA application_id=${novaApplication};
    PRAGMA user_version=${dbVersion};
    CREATE TABLE workspace(id INTEGER PRIMARY KEY CHECK(id=1),
      saved_at INTEGER NOT NULL, settings TEXT NOT NULL CHECK(json_valid(settings)))`)
  for (const [name, fields] of Object.entries(records)) {
    const columns = fields.map(k => `"${k}" GENERATED ALWAYS AS (json_extract(data, '$.${k}')) VIRTUAL`)
    db.exec(`CREATE TABLE "${name}" (position INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE,
      data TEXT NOT NULL CHECK(json_valid(data)), ${columns.join(',')})`)
  }
}
function read(db) {
  const schema = db.prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name").all()
  if (scalar(db,'PRAGMA application_id') !== novaApplication ||
      scalar(db,'PRAGMA user_version') !== dbVersion ||
      schema.map(row=>row.name).join('|') !== ['workspace',...tables].sort().join('|') ||
      scalar(db,'PRAGMA quick_check') !== 'ok') throw Error('Incompatible or damaged Nova database.')
  const state = JSON.parse(scalar(db,'SELECT settings FROM workspace WHERE id=1'))
  for (const name of tables) {
    state[name] = db.prepare(`SELECT data FROM "${name}" ORDER BY position`).all().map(r => JSON.parse(r.data))
  }
  return validate(state)
}
export function importFile(file) {
  if (statSync(file).size > maxBytes) throw Error('Database exceeds 64 MB.')
  const db = new DatabaseSync(file,{readOnly:true})
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON')
    return read(db)
  } finally { db.close() }
}
function write(db, state) {
  validate(state)
  const settings = {...state}
  for (const name of tables) {
    delete settings[name]
    db.exec(`DELETE FROM "${name}"`)
    const insert = db.prepare(`INSERT INTO "${name}" (position,id,data) VALUES (?,?,?)`)
    state[name].forEach((item, i) => insert.run(i, name==='chat' ? String(i) : item.id, JSON.stringify(item)))
  }
  db.prepare('INSERT OR REPLACE INTO workspace VALUES(1,?,?)').run(state._savedAt,JSON.stringify(settings))
  if (scalar(db,'PRAGMA page_count') * scalar(db,'PRAGMA page_size') > maxBytes)
    throw Error('Database exceeds 64 MB. Export a JSON backup and reduce the history.')
}

export class Store {
  constructor(folder, seed) {
    this.folder = folder
    this.file = join(folder,DB_NAME)
    this.backups = join(folder,'backups')
    const exists = existsSync(this.file)
    mkdirSync(folder,{recursive:true})
    this.db = new DatabaseSync(this.file)
    const db = this.db
    try {
      db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=2500; PRAGMA synchronous=FULL')
      this.revision = scalar(db,'PRAGMA data_version')
      if (!exists) transaction(db,()=>{
        createSchema(db)
        write(db,{...(seed ?? sample()),_savedAt:Date.now()})
      })
      this.state = read(db)
      this.daily()
    } catch (err) {
      db.close()
      throw err
    }
  }
  daily() {
    const day = key()
    if (this.day === day) return
    try {
      mkdirSync(this.backups,{recursive:true})
      const file = join(this.backups,'Nova-'+day+'.db')
      if (!existsSync(file)) this.snapshot(file)
      for (const old of readdirSync(this.backups).filter(f=>/^Nova-\d{4}-\d\d-\d\d\.db$/.test(f)).sort().slice(0,-14))
        unlinkSync(join(this.backups,old))
      this.day = day
      this.warning = ''
    } catch {
      this.warning = 'Automatic backup failed. Check free space and folder permissions.'
    }
  }
  snapshot(file) {
    if (existsSync(file)) throw Error('Select a new file name to keep the existing copy.')
    const temp = file+'.'+randomUUID()+'.tmp'
    try {
      this.db.prepare('VACUUM INTO ?').run(temp)
      importFile(temp)
      renameSync(temp,file)
    } finally { if (existsSync(temp)) unlinkSync(temp) }
  }
  save(state, restoring=false) {
    validate(state)
    this.daily()
    if (restoring) {
      mkdirSync(this.backups,{recursive:true})
      this.snapshot(join(this.backups,'Before-restore-'+Date.now()+'.db'))
    }
    const next = {...state,_savedAt:Math.max(Date.now(),this.state._savedAt+1)}
    transaction(this.db,()=>{
      if (scalar(this.db,'PRAGMA data_version') !== this.revision)
        throw Error('The file changed outside Nova. Export your edits as JSON and restart Nova.')
      write(this.db,next)
    })
    this.state = next
  }
  close() { this.db.close() }
}
