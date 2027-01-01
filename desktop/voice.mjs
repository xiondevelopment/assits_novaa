import {app,shell,safeStorage,ipcMain,globalShortcut} from 'electron'
import {join} from 'node:path'
import {existsSync,readFileSync,writeFileSync,rmSync,mkdirSync,readdirSync} from 'node:fs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {chatFile,installModel,onlineChat,offlineChat,speak,transcribe,closeSpeech} from './engines.mjs'
export function folderName(value) {
  if(typeof value!=='string'||!/^[-\p{L}\p{M}\p{N} _]{1,64}$/u.test(value)||!value.trim()||/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(value.trim()))throw Error('Choose a simple folder name.')
  return value.trim()
}
async function control({id,value}){
  const dirs=['downloads','desktop','documents','pictures']
  if(dirs.includes(id)) {
    if(await shell.openPath(app.getPath(id)))throw Error()
  }else if(id==='folder'){
    mkdirSync(join(app.getPath('documents'),folderName(value)))
  }else if(id==='find'){
    if(typeof value!=='string'||!value.trim())throw Error()
    for(const dir of dirs){
      const root=app.getPath(dir)
      if(!existsSync(root))continue
      const file=readdirSync(root,{withFileTypes:true}).find(f=>f.isFile()&&f.name.toLowerCase().includes(value.toLowerCase()))
      if(file){shell.showItemInFolder(join(root,file.name));return file.name}
    }
    return false
  }else if(id==='browser')await shell.openExternal('https://www.google.com/')
  else if(id==='chrome'){
    const file=[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean).map(root=>join(root,'Google/Chrome/Application/chrome.exe')).find(existsSync)
    if(!file||await shell.openPath(file))throw Error()
  }else{
    const system=join(process.env.SystemRoot,'System32')
    const commands=new Map([['calculator','calc.exe'],['notepad','notepad.exe'],['paint','mspaint.exe'],['explorer','explorer.exe']])
    const keys=new Map([['quieter',174],['louder',175],['mute',173]])
    if(commands.has(id)){
      const path=id==='explorer'?join(process.env.SystemRoot,'explorer.exe'):join(system,commands.get(id))
      if(await shell.openPath(path))throw Error()
    }else if(keys.has(id)){
      const key=keys.get(id)
      await promisify(execFile)(join(system,'WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-Command',
        '$w=New-Object -ComObject WScript.Shell; 1..'+(key===173?1:5)+' | ForEach-Object { $w.SendKeys([char]'+key+') }'],{windowsHide:true,timeout:8000})
    }else throw Error()
  }
  return true
}

export function connectVoice(win,home,trusted,show){
  const prefs=join(home,'voice-settings.json'),secret=join(home,'openai.dat')
  const wc=win.webContents
  let cfg={language:'auto',online:false,wake:false,read:true,context:false}
  try{Object.assign(cfg,JSON.parse(readFileSync(prefs,'utf8')))}catch{}
  const info=()=>({...cfg,hasKey:existsSync(secret),installed:existsSync(chatFile(home))})
  const write=()=>{mkdirSync(home,{recursive:true});writeFileSync(prefs,JSON.stringify(cfg))}
  let chat,asr,install
  const notify=(event,data)=>{if(!wc.isDestroyed())wc.send('nova:signal',event,data)}
  const allowed=(w,origin)=>w===wc&&/^nova:\/\/app(?:\/|$)/.test(origin)
  wc.session.setPermissionCheckHandler((w,p,origin,d)=>p==='media'&&allowed(w,origin)&&d.mediaType==='audio')
  wc.session.setPermissionRequestHandler((w,p,cb,d)=>cb(p==='media'&&allowed(w,d.requestingUrl)&&d.isMainFrame!==false&&d.mediaTypes?.length===1&&d.mediaTypes[0]==='audio'))
  ipcMain.handle('nova:voice',async(e,op,arg)=>{
    if(!trusted(e))throw Error('Invalid window')
    if(op==='info')return info()
    if(op==='configure'){
      for(const k of ['wake','read','online','context'])if(typeof arg[k]==='boolean')cfg[k]=arg[k]
      if(['auto','hi','en','mix'].includes(arg.language))cfg.language=arg.language
      if(arg.key){
        if(!safeStorage.isEncryptionAvailable()||!/^sk-[A-Za-z0-9_-]{12,500}$/.test(arg.key))throw Error('Cannot save the API key')
        mkdirSync(home,{recursive:true});writeFileSync(secret,safeStorage.encryptString(arg.key))
      }
      if(arg.remove){rmSync(secret,{force:true});cfg.online=false}
      if(!existsSync(secret))cfg.online=false
      write();return info()
    }
    if(op==='install'){
      if(install)return
      install=new AbortController()
      try{await installModel(home,n=>notify('progress',n),install.signal);return info()}
      finally{install=null}
    }
    if(op==='cancelInstall'){install?.abort();return}
    if(op==='cancel'){chat?.abort();asr?.abort();return}
    if(op==='pc')return control(arg)
    if(op==='speak'&&['hi','en'].includes(arg.lang))return speak(arg.lang,arg.text)
    if(op==='hear'){
      if(!(arg.pcm instanceof Int16Array)||arg.pcm.length>480000||arg.pcm.length<1600)throw Error('Bad audio')
      if(arg.idle){
        if(!cfg.wake||!await speak('wake','wake',arg.pcm))return null
        if(arg.pcm.length<34000)return {wake:true,text:''}
      }
      asr?.abort()
      asr=new AbortController()
      return {wake:arg.idle,text:await transcribe(arg.pcm,cfg.language==='mix'?'hi':cfg.language,asr.signal)}
    }
    if(op==='chat'){
      const controller=new AbortController()
      chat?.abort();chat=controller
      const signal=controller.signal
      const messages=[{role:'user',content:String(arg.q).slice(0,1800)}]
      const context=Array.isArray(arg.context)?arg.context.slice(-4).map(m=>({role:m.role==='nova'?'assistant':'user',content:String(m.text).slice(0,250)})):[]
      let failure=''
      if(cfg.online&&existsSync(secret)){
        try {
          const key=safeStorage.decryptString(readFileSync(secret))
          const result=await onlineChat(key,cfg.context?[...context,...messages]:messages,cfg.language,AbortSignal.any([signal,AbortSignal.timeout(35000)]))
          return {text:result,source:'OpenAI'}
        }catch(e){
          if(signal.aborted)throw e
          failure=e.message.startsWith('Online request')?e.message:'Online AI unavailable'
        }
      }
      if(existsSync(chatFile(home))){
        const result=await offlineChat(home,[...context,...messages],cfg.language,signal)
        if(result)return {text:result,source:failure?'Offline · online request failed':'Offline · Qwen'}
      }
      return {setup:true,failure}
    }
    throw Error('Unsupported operation')
  })
  if(process.platform==='win32')globalShortcut.register('Control+Shift+Space',()=>{show();notify('mic')})
  app.on('will-quit',()=>{asr?.abort();chat?.abort();install?.abort();closeSpeech();globalShortcut.unregisterAll()})
}
