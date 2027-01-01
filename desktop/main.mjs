import { connectVoice } from './voice.mjs'
import { app, BrowserWindow, dialog, ipcMain, Menu, Notification, protocol, shell, Tray, nativeImage } from 'electron'
import { join, dirname, isAbsolute } from 'node:path'
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs'
import { Store, importFile } from './store.mjs'
import { DB_NAME } from '../dist/database.mjs'

const root = join(import.meta.dirname,'..','dist')
const home = join(process.env.LOCALAPPDATA || app.getPath('userData'),'Nova')
const config = join(home,'folder.json')
const entry = 'nova://app/index.html'
const icon = join(root,'assets','icon192.png')
const filters = [{name:'Nova SQLite',extensions:['db','sqlite','sqlite3']}]
let win, tray, store, quitting=false, dirty=false
const show = () => {
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}
function info() {
  return {file:store.file,saved:store.state._savedAt,mode:store.warning?'paused':'linked',detail:store.warning}
}
function selectFolder(folder) {
  if (existsSync(join(folder,DB_NAME))) throw Error('Choose a folder without Novadabase.db. Use Import to read an existing file.')
  const next = new Store(folder,store?.state)
  try {
    mkdirSync(home,{recursive:true})
    writeFileSync(config+'.tmp',JSON.stringify(folder))
    renameSync(config+'.tmp',config)
  } catch (err) { next.close(); throw err }
  store?.close()
  store=next
}
function openStore() {
  let folder = join(home,'data')
  try {
    if (existsSync(config)) {
      folder=JSON.parse(readFileSync(config,'utf8'))
      if (!isAbsolute(folder) || !existsSync(join(folder,DB_NAME))) throw Error('Custom database missing')
    }
    store=new Store(folder)
  } catch {
    const result=dialog.showMessageBoxSync({type:'error',title:'Nova',message:'Cannot open your database',
      detail:'Check the drive and folder permissions, then restart Nova. To recover from a backup, start in a new folder and use Database → Import. Your previous files will be kept.\n\n'+folder,
      buttons:['Quit','Choose a new folder'],defaultId:0,cancelId:0})
    if (result!==1) return false
    const dir=dialog.showOpenDialogSync({properties:['openDirectory','createDirectory']})?.[0]
    if (!dir) return false
    selectFolder(dir)
  }
  return true
}

function desktopIPC() {
  const trusted=e=>e.sender===win.webContents && e.senderFrame===win.webContents.mainFrame && e.senderFrame.url===entry
  connectVoice(win,home,trusted,show)
  ipcMain.handle('nova:load', e=>{
    if (!trusted(e)) throw Error('Invalid window')
    return {state:store.state,info:info()}
  })
  // A completed edit always has a commit result before the renderer can close.
  ipcMain.on('nova:save',(e,state,restore)=>{
    if (!trusted(e)) {e.returnValue=null;return}
    try {
      store.save(state,restore===true)
      dirty=false
      e.returnValue=info()
    } catch (error) {
      if (!restore) dirty=true
      e.returnValue={...info(),mode:'error',detail:'Could not save. '+error.message}
    }
  })
  ipcMain.on('nova:notify',(e,body)=>{
    if (!trusted(e)||!store.state.reminders||typeof body!=='string'||!Notification.isSupported()) return
    const alert=new Notification({title:'Nova',body:body.slice(0,300),icon})
    alert.on('click',show)
    alert.show()
  })
  ipcMain.handle('nova:files',async(e,action)=>{
    if (!trusted(e)) throw Error('Invalid window')
    try {
      if (action==='open') {
        const error=await shell.openPath(store.folder)
        if (error) throw Error(error)
      } else if (action==='import') {
        const result=await dialog.showOpenDialog(win,{title:'Import a copy of a Nova database',filters,properties:['openFile']})
        if (!result.canceled) return {state:importFile(result.filePaths[0])}
      } else if (action==='backup') {
        if (dirty) throw Error('Export a JSON backup to include unsaved edits.')
        const result=await dialog.showSaveDialog(win,{title:'Save a new database copy',defaultPath:'Nova-'+Date.now()+'.db',filters})
        if (!result.canceled) {
          store.snapshot(result.filePath)
          return {message:'Database backup saved'}
        }
      } else if (action==='change') {
        if (dirty) throw Error('Save your changes before switching folders.')
        const result=await dialog.showOpenDialog(win,{title:'Copy the current database to a new private folder',properties:['openDirectory','createDirectory']})
        if (!result.canceled) {
          selectFolder(result.filePaths[0])
          return {info:info(),message:'Now saving in the new folder. The previous file was kept.'}
        }
      }
    } catch (err) { return {error:err.message} }
    return {}
  })
}

function setupTray() {
  tray=new Tray(nativeImage.createFromPath(icon).resize({width:20,height:20}))
  tray.setToolTip('Nova • Open your workspace')
  const items=[{label:'Open Nova',click:show},
    {label:'Speak to Nova',click:()=>{show();win.webContents.send('nova:signal','mic')}},
    {label:'Turn microphone off',click:()=>win.webContents.send('nova:signal','off')}]
  if (process.platform==='win32' && app.isPackaged) {
    items.push({label:'Start with Windows',type:'checkbox',checked:app.getLoginItemSettings().openAtLogin,
      click:item=>app.setLoginItemSettings({openAtLogin:item.checked})})
  }
  items.push({type:'separator'},{label:'Quit Nova',click:()=>app.quit()})
  tray.setContextMenu(Menu.buildFromTemplate(items))
  tray.on('click',show)
}

function serveUI() {
  const types={html:'text/html',css:'text/css',mjs:'text/javascript',js:'text/javascript',svg:'image/svg+xml',png:'image/png',webp:'image/webp',ttf:'font/ttf'}
  const csp="default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
  protocol.handle('nova',request=>{
    const url=new URL(request.url)
    const name=url.pathname.slice(1)
    if (url.host!=='app'|| !/^(index\.html|(styles|voice)\.css|(app|brain|model|database|voice|commands|capture)\.mjs|assets\/[a-zA-Z0-9_-]+\.(js|ttf|webp|png|svg))$/.test(name))
      return new Response(null,{status:404})
    let bytes=readFileSync(join(root,name))
    if (name==='index.html') bytes=bytes.toString().replace('</head>','<link rel="stylesheet" href="voice.css"></head>').replace(/^.*(?:app\.webmanifest|vendor\/sql-wasm\.js).*$/gm,'')
    return new Response(bytes,{headers:{'Content-Type':types[name.split('.').pop()],'Content-Security-Policy':csp}})
  })
}

async function start() {
  if (!openStore()) return app.quit()
  if (process.platform==='win32') {
    const appUserModelId='com.xiondevelopment.nova'
    app.setAppUserModelId(appUserModelId)
    const shortcut=join(app.getPath('appData'),'Microsoft','Windows','Start Menu','Programs','Nova.lnk')
    if (existsSync(shortcut)) {
      try {
        if (shell.readShortcutLink(shortcut).target.toLowerCase()===process.execPath.toLowerCase())
          shell.writeShortcutLink(shortcut,'update',{appUserModelId})
      } catch { /* The shortcut may be managed by Windows. */ }
    }
  }
  Menu.setApplicationMenu(null)
  serveUI()
  win=new BrowserWindow({width:1320,height:860,minWidth:760,minHeight:560,backgroundColor:'#f7faf9',icon,
    webPreferences:{preload:join(import.meta.dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,
      sandbox:true,backgroundThrottling:false,webviewTag:false}})
  win.webContents.session.setPermissionRequestHandler((_wc,_permission,cb)=>cb(false))
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.on('close',e=>{
    if (!quitting && tray) {e.preventDefault();win.hide()}
  })
  desktopIPC()
  if (process.platform==='win32') setupTray()
  await win.loadURL(entry)
  const timer=setInterval(()=>store.daily(),60*60*1000)
  timer.unref()
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  protocol.registerSchemesAsPrivileged([{scheme:'nova',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
  app.on('second-instance',show)
  app.on('before-quit',e=>{
    if (dirty && dialog.showMessageBoxSync(win,{type:'warning',message:'There are unsaved edits. Return to Nova to export a JSON backup.',buttons:['Return to Nova','Quit without saving'],cancelId:0})===0) {
      e.preventDefault();show();return
    }
    quitting=true
  })
  app.on('will-quit',()=>{store?.close();tray?.destroy()})
  app.whenReady().then(start).catch(err=>{dialog.showErrorBox('Nova could not start',err.message);app.quit()})
}
