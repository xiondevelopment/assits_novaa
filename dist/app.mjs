import {DB_NAME, browserDatabase, encodeDatabase, decodeDatabase} from './database.mjs'
import {uid,key,pad,today,timeNow,shift,format,label,when,monday,dateOf,timeString,timeEnd,sortTime,rank,prioritySort,plural,colors,priorities,newTask,sample,validBackup,clearSamples,complete} from './model.mjs'
import {applicable,answer,generate,modelOptions} from './brain.mjs'
const $=s=>document.querySelector(s)
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const icon=(name,size=18,cl='')=>`<svg aria-hidden="true" class="icon ${cl}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${window.ICONS[name]||''}</svg>`
const btn=(action,name,content,cl='',id='',extra='')=>`<button type="button" data-action="${action}" data-id="${esc(id)}" aria-label="${esc(name)}" class="${cl}" ${extra}>${content}</button>`
const ib=(action,name,glyph,id='',size=18,cl='')=>btn(action,name,icon(glyph,size),'ib '+cl,id,'title="'+esc(name)+'"')
const go=(page,text,cl='')=>btn('nav',text,text,cl,page)
const orb='<span class="orb" aria-hidden="true"></span>'
const choices=(rows,sel)=>rows.map(([id,n])=>`<option value="${esc(id)}" ${String(id)===String(sel)?'selected':''}>${esc(n)}</option>`).join('')
const D=$('#dialog'),STORE='nova.daily.v1'
let voice=null
const desktop=window.novaDesktop
let s,storageOK=true
let view='home',selected=today(),projectID='',filter='all',order='due',query='',day=today(),showDone=true,modal='',draft=null,steps=[],backup=null,toastTimer,pending=null,loading=false,modelStatus='',installEvent=null,baseChat='',menuOpen=false
const project=id=>s.projects.find(p=>p.id===id)
const task=id=>s.tasks.find(t=>t.id===id)
const hue=id=>colors[project(id)?.color]||colors.slate
const tone=id=>`--dot:${hue(id)[0]};--tint:${hue(id)[1]};--ink:${hue(id)[2]}`
const badge=id=>project(id)?`<span class="tag" style="${tone(id)}">${esc(project(id).name)}</span>`:''
const projectOptions=id=>choices([['','No project'],...s.projects.map(p=>[p.id,p.name])],id)
const dateName=d=>format(d,{weekday:'long',month:'long',day:'numeric',year:'numeric'})
const stamp=n=>label(key(new Date(n)))+' · '+timeString(timeNow(new Date(n)))
function elapsed(n){const m=Math.floor((Date.now()-n)/60000);return m<1?'Just now':m<60?m+'m ago':m<1440?Math.floor(m/60)+'h ago':stamp(n)}
const initial=()=>esc(s.name.trim().split(/\s+/).slice(0,2).map(n=>n[0]||'').join('').toUpperCase())
let database=null, dbSQL=null, dbInfo={mode:'opening',folder:'',saved:0}, reviewFile=null, dbBusy=false
const mayLinkFolder=()=>typeof window.showDirectoryPicker==='function'&&window.top===window.self
function dbLabel(){
 const labels={opening:'Opening',ready:'On device',linked:'Connected',saving:'Saving…',permission:'Reconnect',paused:'File paused',changed:'Review file',error:'Save failed',unavailable:'Browser only'}
 return labels[dbInfo.mode]||'Check storage'
}
function dbFlagged(){return ['changed','paused','permission','error','unavailable'].includes(dbInfo.mode)}
function dbSidebar(){
 return btn('db-settings','Local database · '+dbLabel(),icon('Database',18)+'<span>Database</span><i class="db-state '+(dbFlagged()?'attention':'')+'" title="'+dbLabel()+'"></i>','navitem db-side')
}
function dbSettings(){
 const linked=!!dbInfo.folder, warning=dbFlagged(), busy=dbBusy||dbInfo.mode==='saving'||dbInfo.mode==='opening'
 const control=(action,title,glyph,cl='secondary')=>btn(action,title,icon(glyph,16)+title,cl,'',busy?'disabled':'')
 const whenSaved=dbInfo.saved?new Date(dbInfo.saved).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'}):''
 if(desktop) return `<div class="db-head">
 <div class="db-emblem">${icon('Database',23)}</div>
 <div class="fill"><h2>Local database</h2><span class="dbname">SQLite · ${DB_NAME}</span></div>
 <span class="db-badge ${warning?'attention':''}" role="status">${dbInfo.mode==='paused'?'Check backups':dbLabel()}</span></div>
 <p>Edits save directly to this file. Nova keeps 14 daily backups in the backups subfolder and makes a separate copy before each restore.</p>
 <div class="db-info"><div>${icon('HardDrive',17)}<span style="overflow-wrap:anywhere">${esc(dbInfo.file)}</span></div><small>Last save · ${esc(whenSaved)}</small></div>
 ${dbInfo.detail?'<p class="db-warning">'+esc(dbInfo.detail)+'</p>':''}
 <div class="buttonrow">
 ${control('native-import','Import .db','Upload','primary')}
 ${control('native-backup','Save a copy','Download')}
 ${control('native-open','Show folder','FolderOpen')}
 ${control('native-change','Change folder','FolderPlus')}
 ${dbInfo.mode==='error'?control('native-retry','Retry save','RefreshCw','primary'):''}
 </div><small>Changing folders copies your workspace and keeps the original. Keep all copies private. Chats and memories are stored in plain text.</small>`
 return `<div class="db-head"><div class="db-emblem">${icon('Database',23)}</div><div class="fill"><h2>Local database</h2><span class="dbname">${DB_NAME}</span></div><span class="db-badge ${warning?'attention':''}" role="status">${dbLabel()}</span></div>
 <p>${!database?'SQLite storage is unavailable here. Your browser workspace and JSON backups still work.':linked?'Nova saves your workspace on this device. '+(dbInfo.mode==='linked'?'Changes also save to the connected file.':'The browser copy remains available.'):'Nova saves your workspace in a local SQLite database in this browser. '+(mayLinkFolder()?'Choose a folder to keep an automatically updated file on your computer.':'Open Nova directly in desktop Chrome or Edge to connect a folder. You can also download a copy here.')}</p>
 ${database?`<div class="db-info"><div>${icon('HardDrive',17)}<span>${linked?esc(dbInfo.folder)+' / '+DB_NAME:'Browser storage'}</span></div><small>${whenSaved?'Last local save · '+esc(whenSaved):'Waiting to save'}</small></div>`:''}
 ${dbInfo.detail?'<p class="db-warning">'+esc(dbInfo.detail)+'</p>':''}
 <div class="buttonrow">
 ${database&&mayLinkFolder()&&!linked?control('db-folder','Connect folder','FolderPlus','primary'):''}
 ${database&&linked&&warning?control('db-resume',dbInfo.mode==='changed'?'Review file':'Reconnect','RefreshCw','primary'):''}
 ${database&&linked?control('db-unlink','Disconnect','FolderOpen'):''}
 ${dbSQL?control('db-download','Download .db','Download')+control('db-import','Open .db','Upload'):''}
 <input type="file" accept=".db,.sqlite,.sqlite3,application/vnd.sqlite3" hidden id="db-upload"></div>
 <small>${linked?'Disconnecting keeps both copies. '+(!dbInfo.persistent?'Reconnect after each visit. ':''):''}The file includes chat and memories in plain text. Keep it in a private folder.</small>`
}
function dbPaint(info){
 if(info)dbInfo=info
 const el=$('#db-panel');if(el)el.innerHTML=dbSettings()
 const side=$('.db-side');if(side)side.outerHTML=dbSidebar()
 const banner=$('#db-alert')
 if(banner){
  const show=dbFlagged()&&view!=='settings'
  banner.hidden=!show
  banner.innerHTML=show?icon('TriangleAlert',16)+'<span>'+esc(dbInfo.detail||'Local database unavailable.')+'</span>'+btn('db-settings','Check database','Check database','link'):''
 }
}
function writeCache(){
 try{localStorage.setItem(STORE,JSON.stringify(s));storageOK=true;$('#warning')?.remove()}
 catch{storageOK=false;warnStorage()}
}
function saveDesktop(state,restore=false){
 try{
  const info=desktop.save(state,restore)
  if(!info||info.mode==='error')throw Error(info?.detail||'Database unavailable.')
  state._savedAt=info.saved
  dbPaint(info)
  return true
 }catch(e){
  if(restore)toast('Restore failed. Current workspace kept.')
  else dbPaint({...dbInfo,mode:'error',detail:e.message+' Export a JSON backup before quitting.'})
  return false
 }
}
function save(){
 if(desktop)return saveDesktop(s)
 s._savedAt=Math.max(Date.now(),(Number(s._savedAt)||0)+1)
 writeCache()
 if(database)database.save(structuredClone(s)).catch(()=>toast('Database save failed. Export a backup.','db-settings','Settings'))
}
function warnStorage(){
 if(!$('#warning'))$('#layout').insertAdjacentHTML('beforebegin','<div id="warning">'+(database?'Browser cache unavailable. Wait for SQLite to finish saving before leaving.':'Storage unavailable. Export a backup before leaving this page.')+'</div>')
}
async function setupDatabase(){
 if(desktop){
  try{
   const {state,info}=await desktop.load()
   s=state;dbInfo=info
   try{voice=await (await import('./voice.mjs')).initVoice({ask,toast,getState:()=>s})}
   catch(e){console.error('Voice setup failed',e)}
   render();dbPaint();tick();setInterval(tick,1000)
  }catch{$('#main').textContent='Could not load the desktop workspace. Quit Nova from the tray and restart.'}
  return
 }
 let cached=null
 try{
  const raw=localStorage.getItem(STORE);if(raw){cached=JSON.parse(raw);if(!validBackup(cached))throw Error('Unreadable browser cache')}
 }catch{cached=null;storageOK=false}
 s=cached||sample()
 try{
  const inline=$('#nova-sqlite')
  const source=inline?{wasmBinary:Uint8Array.from(atob(inline.textContent.trim()),c=>c.charCodeAt(0))}:{locateFile:()=>new URL('./vendor/sql-wasm.wasm',document.baseURI).href}
  dbSQL=await window.initSqlJs(source)
  const driver=await browserDatabase(dbSQL,STORE,dbPaint)
  s=await driver.load(s)
  database=driver
  if(storageOK)writeCache()
 }catch(e){
  dbInfo={mode:'unavailable',detail:'SQLite could not open. Changes stay in the browser cache. Export a backup before clearing browser data.'}
  if(!cached&&storageOK)writeCache()
 }
 render();tick();setInterval(tick,1000)
}
async function desktopFiles(action){
 if(dbBusy)return
 if(action==='native-retry'){saveDesktop(s);return}
 dbBusy=true;dbPaint()
 try{
  const result=await desktop.files(action.slice(7))
  if(result.error)throw Error(result.error)
  if(result.info)dbInfo=result.info
  if(result.message)toast(result.message)
  if(result.state){
   backup=result.state
   confirmBox('Import this database?',plural(backup.tasks.length,'task')+' and '+plural(backup.notes.length,'note')+' will replace your workspace. Nova will back up the current database first. The source file stays unchanged.','restore','','Import database')
  }
 }catch(e){
  dialog('db-error','Database connection',`<p class="description">${esc(e.message)}</p><div class="footer">${btn('close','Close dialog','Close','primary')}</div>`,'','compact')
 }finally{dbBusy=false;dbPaint()}
}
async function handleDB(action){
 if(dbBusy)return
 if(action==='db-import'){const input=$('#db-upload');input.value='';input.click();return}
 dbBusy=true;dbPaint()
 try{
  if(action==='db-folder'||action==='db-resume'){
   let result
   if(action==='db-folder'){
    const dir=await window.showDirectoryPicker({id:'nova-database',mode:'readwrite',startIn:'documents'})
    result=await database.choose(dir)
   }else result=await database.reconnect()
   if(result){
    reviewFile=result
    const state=result.state
    dialog('db-confirm','Open the existing database?',`<p class="description">${esc(result.link.folder)} / ${DB_NAME} contains ${plural(state.tasks.length,'task')} and ${plural(state.notes.length,'note')}. Opening it will replace this browser’s workspace. The existing file will be used for future saves.</p>
     <div class="buttonrow">${btn('export','Back up current workspace',icon('Download',15)+'Back up current workspace','link')}</div>
     <div class="footer">${btn('close','Cancel','Cancel','secondary')}${btn('db-confirm','Open database','Open database','primary')}</div>`,'','compact')
   }else if(dbInfo.mode==='linked')toast('Connected to '+DB_NAME)
  }else if(action==='db-confirm'&&reviewFile){
   const restored=await database.useExisting(reviewFile)
   pending?.abort();pending=null;modelAbort?.abort()
   restored.reminders=false;restored.model=false
   s=restored;reviewFile=null;baseChat='';writeCache();navigate('home');toast('Opened '+DB_NAME)
  }else if(action==='db-unlink'){
   await database.disconnect();toast('Folder disconnected. Your file was kept.')
  }else if(action==='db-download'){
   const blob=new Blob([encodeDatabase(dbSQL,s)],{type:'application/vnd.sqlite3'})
   const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=DB_NAME;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000)
  }
 }catch(e){
  if(e.name==='AbortError')return
  const text=e.name==='NotAllowedError'?'Folder permission was not granted.':e.name==='NotFoundError'?'The linked file was moved or removed. Disconnect and choose a folder again.':e.name==='SecurityError'?'Open Nova directly in a browser tab and try again.':'Unable to use that database. Select a private folder with a valid Nova file, or an empty folder.'
  if(D.open)hide()
  dialog('db-error','Database connection',`<p class="description">${esc(text)} Your current workspace is unchanged.</p><div class="footer">${btn('close','Close dialog','Close','primary')}</div>`,'','compact')
 }finally{dbBusy=false;dbPaint()}
}
async function openDBFile(file){
 if(!file)return
 try{
  if(file.size>64*1024*1024)throw Error('Too large')
  const data=decodeDatabase(dbSQL,new Uint8Array(await file.arrayBuffer()))
  backup=data
  confirmBox('Import SQLite database?',plural(data.tasks.length,'task')+' and '+plural(data.notes.length,'note')+' will replace the current workspace.'+(dbInfo.folder?' This will also update your connected file.':' This imports a copy. Use Connect folder for automatic saves.'),'restore','','Import database')
 }catch{toast('Select a valid Nova SQLite database under 64 MB.')}
}
window.addEventListener('beforeunload',e=>{if(database?.jobs||dbBusy){e.preventDefault();e.returnValue=true}})

function log(text,type='log',project=''){s.updates.unshift({id:uid(),text,type,project,at:Date.now()})}
function toast(text,action='',title='',id=''){
 clearTimeout(toastTimer)
 const n=$('#notice');n.innerHTML=icon('CircleCheckBig',19)+`<span>${esc(text)}</span>`+(action?btn(action,title,title,'',id):'')
 n.classList.add('on');toastTimer=setTimeout(()=>n.classList.remove('on'),action?6200:3100)
}
function hide(){D.close();modal='';D.innerHTML='';D.className=''}
function dialog(type,name,body='',extra='',cl=''){
 modal=type;D.className=cl;D.innerHTML=`<div class="modal-title"><h2 id="dialog-title">${esc(name)}</h2>${extra}${ib('close','Close','X')}</div>${body}`
 if(!D.open)D.showModal()
 D.scrollTop=0
 const el=D.querySelector('[autofocus]');if(el)el.focus()
}
function footer(label='Save',remove='',id=''){return `<div class="footer">${remove?ib(remove,'Delete','Trash2',id,18,'danger'):''}<span class="fill"></span>${btn('close','Cancel','Cancel','secondary')}<button class="primary" type="submit">${esc(label)}</button></div>`}
function confirmBox(title,text,action,id='',cta='Delete'){
 dialog('confirm',title,`<p class="description">${esc(text)}</p><div class="footer">${btn('close','Cancel','Cancel','secondary')}${btn(action,cta,cta,'primary red',id)}</div>`,'','compact')
}
function navigate(id){
 view=id;projectID='';filter='all';query='';order='due';selected=today();menuOpen=false
 if(id.startsWith('proj-')){projectID=id.slice(5);view='tasks'}
 hide();render();window.scrollTo({top:0});if(view==='chat')$('#chatinput')?.focus({preventScroll:true})
}
function changed(msg=''){save();hide();render();if(msg)toast(msg)}
function shell(){
 const open=s.tasks.filter(t=>!t.done).length
 const links=[['home','LayoutDashboard','Overview'],['tasks','CircleCheckBig','My tasks',open],['calendar','CalendarDays','Calendar'],['notes','NotebookPen','Notes'],['updates','Activity','Updates'],['chat','AudioLines','Ask Nova','AI']]
 $('#layout').classList.toggle('mobile-open',menuOpen)
 $('#sidebar').innerHTML=`<div class="brand">${btn('nav','Nova home','<img src="assets/nova.svg" alt="" width="36" height="36">Nova','brand-link','home')}${ib('menu','Close navigation','X','',20,'mobile')}</div>
 <nav>${links.map(([k,i,n,c])=>btn('nav',n,icon(i,20)+n+(c?`<span class="counter ${k==='chat'?'ai':''}">${c}</span>`:''),'navitem '+(view===k&&!projectID?'active':''),k)).join('')}</nav>
 <section class="projects"><div class="eyebrow">Projects${ib('project','Add project','Plus','',17)}</div>
 ${s.projects.map(p=>btn('nav',p.name,`<span class="pdot" style="${tone(p.id)}"></span><span class="truncate">${esc(p.name)}</span>`,'navitem proj '+(projectID===p.id?'active':''),'proj-'+p.id)).join('')}
 ${!s.projects.length?btn('project','Add project',icon('Plus',16)+'Add project','navitem muted'):''}</section>
 <div class="bottomnav">
 ${dbSidebar()}
 ${btn('nav','Settings',icon('Settings',19)+'Settings','navitem '+(view==='settings'?'active':''),'settings')}
 ${btn('nav','Local AI settings',`<span class="led"></span>${desktop?'Voice &amp; AI settings':'Local AI active'}`,'local','settings')}
 </div>
 ${btn('nav','Profile and settings',`<span class="avatar">${initial()}</span><span class="who"><b class="truncate">${esc(s.name)}</b><small>Personal workspace</small></span>${icon('ChevronsUpDown',15)}`,'profile','settings')}`
 $('#top').innerHTML=`<div class="bar">${ib('menu','Toggle sidebar','PanelLeft','',19,'desktop')}${ib('menu','Navigation','Menu','',22,'mobile')}<span class="bar-divider"></span>
 <span class="today-date">${icon('CalendarDays',17)}<span class="desktop">${dateName(today())}</span><span class="mobile">${format(today(),{weekday:'short',month:'short',day:'numeric'})}</span></span>
 <span class="fill"></span>
 ${btn('search','Search workspace',icon('Search',17)+'<span>Search...</span><kbd>Ctrl K</kbd>','searchbox')}
 ${voice?.button(false)||''}
 ${btn('alerts','Notifications',icon('Bell',20)+(s.updates.some(u=>u.at>s.read)?'<i></i>':''),'ib bell')}
 ${btn('add','New task',icon('Plus',18)+'<span>New task</span>','primary newtask')}</div>`
}
function render(){
 const previous=$('#heroinput')?.value
 shell()
 $('#main').innerHTML=({home,calendar,tasks:taskPage,notes:notePage,updates:updatePage,settings,chat})[view]()
 document.title='Nova · '+({home:'Overview',tasks:project(projectID)?.name||'My tasks',calendar:'Calendar',notes:'Notes',updates:'Updates',settings:'Settings',chat:'Ask Nova'})[view]
 if(previous&&$('#heroinput'))$('#heroinput').value=previous
 if(!storageOK)warnStorage()
 if(view==='chat')scrollMessages()
 if(view==='settings'&&!desktop)checkModel()
 voice?.paint()
 dbPaint()
}
const prompts=[['CalendarRange','Plan my day'],['Target','What’s next?'],['AlignLeft','Daily summary']]
const quick=()=>`<div class="quick">${prompts.map(([i,t])=>btn('ask',t,icon(i,16)+t,'',t)).join('')}</div>`
const askform=(id,placeholder)=>`<form class="askbar" id="${id}">${orb}<input id="${id}input" aria-label="Ask Nova" autocomplete="off" maxlength="2000" name="ask" placeholder="${placeholder}" ${id==='chat'?'value="'+esc(baseChat)+'"':''}>${voice?.button(true)||''}${pending?ib('stop-model','Stop generating','Square','',15,'send'):`<button class="send" aria-label="Send to Nova">${icon('Send',18)}</button>`}</form>`
function home(){
 const list=s.tasks.filter(t=>t.date===today()).sort(rank)
 const done=list.filter(t=>t.done).length,left=list.length-done,high=list.filter(t=>!t.done&&t.priority===1).length
 const hour=new Date().getHours(),greeting=hour<12?'morning':hour<17?'afternoon':'evening'
 const overdue=s.tasks.filter(t=>!t.done&&t.date<today()).length
 const status=left?`You have <b>${plural(left,'task')}</b> left today.${high?' <b>'+high+'</b> '+(high===1?'is':'are')+' high priority.':''}`:list.length?'All caught up. You finished all '+plural(done,'task')+' today.':'Your schedule is open. What would you like to work on?'
 return `<section class="hero"><div class="intro"><h1>Good ${greeting}, ${esc(s.name.split(' ')[0])}</h1><p>${status}</p>
 ${askform('hero','Ask Nova anything or add a task...')}${quick()}</div></section>
 <div class="grid"><section class="panel taskpanel"><div class="panel-heading"><h2>Today’s tasks</h2><span class="progress"><span class="mini-ring" style="--pct:${list.length?done/list.length*100:0}%"></span>${done}/${list.length}</span><span class="fill"></span>${go('tasks','View all','link')}${ib('task-options','Task display options','SlidersHorizontal','',17)}</div>
 ${overdue?btn('overdue','Review overdue tasks',icon('AlarmClock',16)+plural(overdue,'overdue task'),'late'):''}
 <div class="rows">${list.length?list.filter(t=>showDone||!t.done).slice(0,8).map(t=>taskRow(t)).join('')||empty('CheckCheck','All tasks complete','Completed tasks are hidden.'):empty('ListTodo','A fresh start','Add a task or ask Nova to plan your day.')}</div>
 ${btn('add','Add task',icon('Plus',18)+'Add task','addline')}</section>
 ${schedule()}<section class="panel recent"><div class="panel-heading"><h2>Recent updates</h2><span class="fill"></span>${go('updates','View all','link')}</div>${updatesList(s.updates.slice(0,3))}</section>${focusCard()}</div>
 ${s.samples?`<div class="sample-hint">This workspace includes sample data. ${btn('clear-samples','Remove sample data','Remove samples','link')}</div>`:''}`
}
function empty(i,title,desc=''){return `<div class="empty">${icon(i,27)}<b>${esc(title)}</b>${esc(desc)}</div>`}
function taskRow(t,full=false){
 const dateText=full?label(t.date)+(t.time?' · '+timeString(t.time):''):timeString(t.time)
 return `<div class="taskrow ${t.done?'done':''} ${full?'full':''}">
 ${btn('toggle',(t.done?'Reopen ':'Complete ')+t.title,t.done?icon('Check',14):'','check',t.id,'aria-pressed="'+!!t.done+'"')}
 ${btn('task',t.title,`<span class="task-title">${esc(t.title)}${t.steps.length?`<small>${icon('ListChecks',14)}${t.steps.filter(x=>x.done).length}/${t.steps.length}</small>`:''}${t.repeat!=='none'?icon('Repeat2',14):''}</span>
 <span class="category">${badge(t.project)}</span>
 <span class="time ${full&&!t.done&&t.date<today()?'over':''}">${dateText?icon('Clock3',14)+esc(dateText):''}</span>
 <span class="flag p${t.priority}" title="${priorities[t.priority]} priority" aria-label="${priorities[t.priority]} priority">${icon('Flag',16)}</span>`,'rowbody',t.id)}
 </div>`
}
function schedule(){
 const first=monday(selected),week=Array.from({length:7},(_,i)=>shift(first,i))
 const list=s.tasks.filter(t=>t.date===selected&&t.time).sort(sortTime)
 return `<section class="panel schedule"><div class="panel-heading"><h2>Schedule</h2><span class="fill"></span>${btn('open-calendar','Open calendar',format(selected,{month:'short',year:'numeric'}),'monthlink')}${ib('week','Previous week','ChevronLeft','-1',17)}${ib('week','Next week','ChevronRight','1',17)}</div>
 <div class="week">${week.map(d=>btn('day',dateName(d),`<span>${format(d,{weekday:'short'})[0]}</span><b>${dateOf(d).getDate()}</b>`,'day '+(selected===d?'chosen':d===today()?'now':''),d)).join('')}</div>
 <div class="agenda">${list.map(t=>btn('task',t.title,`<span class="event-time">${timeString(t.time)}</span><span class="event-body" style="${tone(t.project)}"><b class="truncate">${esc(t.title)}</b><small class="truncate">${t.duration} min${project(t.project)?' · '+esc(project(t.project).name):' · Ends '+timeEnd(t)}</small></span>`,'event '+(t.done?'finished':''),t.id)).join('')||empty('CalendarDays','No timed tasks',label(selected))}</div>
 ${list.length<4?btn('add','Schedule a task',icon('Plus',16)+'Schedule a task','addline',selected):''}</section>`
}
function focusTime(){return s.timer.end?Math.max(0,Math.ceil((s.timer.end-Date.now())/1000)):s.timer.remaining}
const countdown=()=>pad(Math.floor(focusTime()/60))+':'+pad(focusTime()%60)
function focusCard(){
 const t=s.timer,txt=t.end?'Pause':t.remaining===t.minutes*60?'Start focus':'Resume'
 return `<section class="panel focus"><div class="panel-heading"><h2>Focus timer</h2><span class="fill"></span>${ib('focus','Timer settings','SlidersHorizontal')}</div>
 <div class="focusbody">${btn('focus','Configure focus timer',icon('Timer',25)+'<strong id="countdown">'+countdown()+'</strong>','count')}${btn('play',txt,icon(t.end?'Pause':'Play',15)+txt,'primary')}${t.remaining!==t.minutes*60||t.end?ib('reset','Reset timer','RotateCcw'):''}</div>
 ${btn('focus','Choose focus task',icon('Target',16)+'<span class="truncate">'+esc(task(t.task)?.title||'Choose a task')+'</span>'+icon('ChevronDown',15),'picktask')}</section>`
}
function heading(title,sub,action=''){return `<div class="heading"><div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div>${action}</div>`}
function taskPage(){
 const list=s.tasks.filter(t=>!projectID||projectID===t.project),open=list.filter(t=>!t.done)
 return `${heading(project(projectID)?.name||'My tasks',plural(open.length,'open task')+' · '+(list.length-open.length)+' completed',projectID?btn('project','Edit project',icon('Pencil',16)+'Edit project','secondary',projectID):'')}
 <section class="panel"><div class="tasktools"><div class="tabs">${[['all','All'],['open','Open'],['today','Today'],['late','Overdue'],['done','Completed']].map(([k,n])=>btn('filter',n,n,k===filter?'selected':'',k)).join('')}</div>
 <select aria-label="Sort tasks" id="sort">${choices([['due','Due date'],['priority','Priority'],['name','Task name']],order)}</select></div>
 <label class="filterbox">${icon('Search',17)}<input placeholder="Filter tasks" aria-label="Filter tasks" id="query" value="${esc(query)}"></label>
 <div class="rows" id="taskrows">${taskRows()}</div>${btn('add','Add task',icon('Plus',18)+'Add task','addline')}</section>`
}
function taskRows(){
 const sorted=s.tasks.filter(t=>(!projectID||projectID===t.project)&&[t.title,t.notes,project(t.project)?.name].join(' ').toLowerCase().includes(query.toLowerCase())&&({all:true,open:!t.done,today:t.date===today(),late:!t.done&&t.date<today(),done:t.done})[filter]).sort((a,b)=>Number(a.done)-Number(b.done)||({due:rank,priority:prioritySort,name:(x,y)=>x.title.localeCompare(y.title)})[order](a,b))
 return sorted.map(t=>taskRow(t,true)).join('')||empty('ListTodo','No matching tasks','Try a different filter or add a new task.')
}
function calendar(){
 const start=selected.slice(0,7)+'-01',first=monday(start),entries=s.tasks.filter(t=>t.date===selected).sort(sortTime)
 const days=Array.from({length:shift(first,35).slice(0,7)===start.slice(0,7)?42:35},(_,i)=>shift(first,i))
 return heading('Calendar','Select a date to see its tasks.',btn('day','Jump to today','Today','secondary',today()))+`
 <section class="panel calendar"><div class="panel-heading"><h2>${format(selected,{month:'long',year:'numeric'})}</h2><span class="fill"></span>${ib('month','Previous month','ChevronLeft','-1')}${ib('month','Next month','ChevronRight','1')}</div>
 <div class="calgrid">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(n=>'<small>'+n+'</small>').join('')}${days.map(d=>{
 const tasks=s.tasks.filter(t=>t.date===d)
 return btn('day',dateName(d)+' '+plural(tasks.length,'task'),`<span>${dateOf(d).getDate()}</span><div>${tasks.slice(0,4).map(t=>'<i style="'+tone(t.project)+'"></i>').join('')}</div>`,'calday '+(d===selected?'sel ':d===today()?'now ':'')+(d.slice(0,7)!==selected.slice(0,7)?'outside':''),d)}).join('')}</div></section>
 <section class="panel"><div class="panel-heading"><h2>${format(selected,{weekday:'long',day:'numeric',month:'short'})}</h2><span class="fill"></span>${btn('add','Add task',icon('Plus',16)+'Add task','link',selected)}</div>${entries.map(t=>taskRow(t)).join('')||empty('CalendarDays','No tasks scheduled')}</section>`
}
function notePage(){
 return heading('Notes','Keep ideas and project details close at hand.',btn('note','New note',icon('Plus',17)+'New note','primary'))+
 `<div class="notelist">${[...s.notes].sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.at-a.at).map(n=>`<article class="panel note"><div class="panel-heading">${badge(n.project)||'<small>Personal note</small>'}<span class="fill"></span>${ib('pin',n.pinned?'Unpin':'Pin',n.pinned?'PinOff':'Pin',n.id)}</div>${btn('note',n.title,'<h2>'+esc(n.title)+'</h2><p>'+esc(n.body)+'</p><small>'+stamp(n.at)+'</small>','notebody',n.id)}</article>`).join('')||'<div class="panel">'+empty('NotebookPen','No notes yet','Write a note here or ask Nova to save one.')+'</div>'}</div>`
}
function updatesList(updates){
 return updates.map(u=>{
  const ic=({done:'Check',task:'ListTodo',log:'PenLine',note:'NotebookPen',focus:'Timer',reminder:'Bell',project:'Folder'})[u.type]||'Activity'
  return `<div class="update"><span class="symbol ${esc(u.type)}">${icon(ic,16)}</span><div class="fill"><span>${esc(u.text)}</span>${view==='updates'?'<small>'+esc(project(u.project)?.name||'Workspace')+' · '+stamp(u.at)+'</small>':''}</div>${view==='updates'?ib('log','Edit update','Pencil',u.id,15):'<small>'+elapsed(u.at)+'</small>'}</div>`
 }).join('')||empty('Activity','No updates yet','Task activity and work logs will appear here.')
}
function updatePage(){
 return heading('Updates','A running history of your work.',btn('log','Add update',icon('Plus',17)+'Add update','primary'))+`
 <section class="panel"><div class="panel-heading"><h2>Activity</h2><span class="fill"></span>${btn('ask','Daily summary',icon('AlignLeft',16)+'Daily summary','link','Daily summary')}</div>${updatesList(s.updates)}</section>`
}
function chat(){
 return heading('Ask Nova','Your personal assistant · '+(voice?voice.mode():s.model?'Local language model enabled':'On-device planner'),s.chat.length?btn('clear-chat','Clear chat',icon('Trash2',16)+'Clear chat','secondary'):'')+`
 <section class="panel conversation"><div class="messages" role="log" aria-live="polite">
 ${s.chat.length?s.chat.map((m,i)=>`<div class="message ${m.role}">${m.role==='nova'?orb:''}<div><div class="bubble">${esc(m.text)}</div>${m.role==='nova'?'<div class="message-tools">'+ib('copy','Copy message','Copy',i,15)+(voice?'<button type="button" class="link" data-voice="replay" data-index="'+i+'">Listen</button>':'')+(m.source?'<span class="voice-source">'+esc(m.source)+'</span>':'')+(m.report?btn('save-summary','Save to Notes','Save to notes','link',i):'')+(m.taskId&&task(m.taskId)?btn('task','Open task','Open task','link',m.taskId):'')+(m.next&&task(m.next)&&!task(m.next).done?btn('start-next','Focus on task','Focus on task','link',m.next):'')+(m.slots?.length&&!m.applied?btn('apply-plan','Schedule suggested times','Schedule suggested times','link',i):'')+(m.setup?go('settings','AI settings','link'):'')+'</div>':''}</div></div>`).join(''):
 `<div class="welcome">${orb}<h2>What can I help with?</h2><p>Ask me to plan your day, remember a preference or log a work update.</p>
 <div class="ideas">${['Remind me to call a client tomorrow at 3 PM','Remember that I prefer quiet mornings','What can you do?'].map(x=>btn('prefill',x,x,'secondary',x)).join('')}</div></div>`}
 ${pending?'<div class="message">'+orb+'<div class="bubble">Thinking…</div></div>':''}</div>
 <div class="compose">${quick()}${askform('chat','Message Nova...')}<small>${icon('LockKeyhole',13)} Saved ${desktop?'on this device':'in this browser'}. ${go('settings','Manage local AI','link')}</small></div></section>`
}
function scrollMessages(){requestAnimationFrame(()=>{const e=$('.messages');if(e)e.scrollTop=e.scrollHeight})}
function settings(){
 return heading('Settings','Manage your workspace and on-device assistant.')+`
 <div class="stack">${voice?.settings()||''}<section class="panel settings" id="db-panel">${dbSettings()}</section>
 <section class="panel settings">
 <h2>${icon('UserRound',19)}Profile</h2>
 <form id="profile"><label>Display name<input name="name" maxlength="60" value="${esc(s.name)}" required></label><button class="primary">Save name</button></form>
 <div class="setting"><div><b>Desktop reminders</b><p>Show a notification when a timed task is due or a focus session ends. ${desktop?'Closing the window keeps Nova in the system tray. Choose Quit Nova there to stop reminders.':'Keep Nova open for reminders.'}</p></div>${btn('reminders','Toggle reminders',s.reminders?'On':'Off',s.reminders?'primary':'secondary')}</div>
 ${installEvent?'<div class="setting"><div><b>Install on this device</b></div>'+btn('install','Install Nova','Install','secondary')+'</div>':''}</section>
 <section class="panel settings"><h2>${icon('Cpu',19)}Local AI</h2>
 <div class="setting"><div><b>Nova planner</b><p>Runs locally without an API key. A small, built-in text classifier recognizes planning requests. Explicit commands can add tasks, take notes and log work.</p></div><span class="good">Active</span></div>
 ${desktop?'':`<div class="setting"><div><b>On-device language model</b><p>For open-ended questions and writing, Nova can use a compatible browser’s built-in English language model. The first download may be several GB. Your messages and workspace context stay on this device.</p>
 <small id="model-status">${esc(modelStatus||'Checking availability…')}</small></div>${btn('model','Manage local language model',s.model?'Disable':'Enable','secondary','',(!s.model||loading)?'disabled id="modelbtn"':'id="modelbtn"')}</div>`}
 <div class="setting"><div><b>Memory</b><p>Tell Nova “Remember that…” to save preferences. Tell Nova when you start work or which project you prefer. Nova uses this to suggest times and break priority ties.</p></div>${btn('memory','Add memory',icon('Plus',16)+'Memory','secondary')}</div>
 ${s.memory.map(m=>'<div class="memoryrow"><span>'+esc(m.text)+'</span>'+ib('forget','Forget memory','Trash2',m.id,16)+'</div>').join('')}</section>
 <section class="panel settings"><h2>${icon('Database',19)}Workspace data</h2><p>${desktop?'Restoring a backup replaces your current workspace.':'Clearing site data removes the browser copy. A connected file on your computer stays in its folder.'} Export a JSON backup to move your workspace, including chats and memories.</p>
 <div class="buttonrow">${btn('export','Export backup',icon('Download',16)+'Export backup','primary')}${btn('import','Restore backup',icon('Upload',16)+'Restore backup','secondary')}<input hidden id="backup" type="file" accept=".json,application/json"></div>
 ${s.samples?'<div class="setting"><div><b>Example workspace</b><p>Keep your own changes and remove the remaining sample items.</p></div>'+btn('clear-samples','Remove samples','Remove samples','secondary danger')+'</div>':''}</section></div>`
}
function stepList(){
 return steps.map((x,i)=>`<div class="step">${btn('step','Toggle subtask',x.done?icon('Check',13):'','check '+(x.done?'checked':''),i)}<span class="fill">${esc(x.title)}</span>${ib('remove-step','Remove subtask','X',i,15)}</div>`).join('')
}
function editor(t){
 draft=t;steps=structuredClone(t.steps)
 const exists=task(t.id)
 dialog('task',exists?'Edit task':'New task',`<form id="taskform" class="edit">
 <label>Task name<input autofocus required name="title" placeholder="What needs to get done?" value="${esc(t.title)}" maxlength="180"></label>
 <div class="pair"><label>Due date<input name="date" type="date" required min="1000-01-01" max="9999-12-31" value="${esc(t.date)}"></label><label>Time (optional)<input name="time" type="time" value="${esc(t.time)}"></label></div>
 <div class="pair"><label>Project<select name="project">${projectOptions(t.project)}</select></label><label>Priority<select name="priority">${choices([[1,'High'],[2,'Medium'],[3,'Low']],t.priority)}</select></label></div>
 <div class="pair"><label>Duration in minutes<input type="number" min="1" max="1440" required name="duration" value="${t.duration}"></label><label>Repeat on completion<select name="repeat">${choices([['none','Never'],['daily','Daily'],['weekly','Weekly']],t.repeat)}</select></label></div>
 <label>Details<textarea rows="2" name="notes" placeholder="Add notes or links..." maxlength="5000">${esc(t.notes)}</textarea></label>
 <div><label for="stepinput">Subtasks</label><div id="steps">${stepList()}</div><div class="stepinput"><input id="stepinput" name="step" maxlength="180" placeholder="Add a step...">${ib('add-step','Add subtask','Plus')}</div></div>
 ${t.sample?'<small>This is a sample task. Save it to keep it as your own.</small>':''}
 ${footer(exists?'Save changes':'Create task',exists?'delete-task':'',t.id)}</form>`)
}
function projectEditor(p){
 draft=p
 dialog('project',p?'Edit project':'New project',`<form id="projectform" class="edit"><label>Project name<input autofocus required name="name" maxlength="40" placeholder="Project name" value="${esc(p?.name)}"></label>
 <fieldset><legend>Project color</legend><div class="colors">${Object.entries(colors).map(([k,[c]])=>`<label style="--bg:${c}"><input aria-label="${k}" type="radio" name="color" value="${k}" ${(p?.color||'blue')===k?'checked':''}><span>${icon('Check',18)}</span></label>`).join('')}</div></fieldset>
 ${footer(p?'Save changes':'Create project',p?'delete-project':'',p?.id)}</form>`,'','compact')
}
function noteEditor(n,body=''){
 draft=n;dialog('note',n?'Edit note':'New note',`<form id="noteform" class="edit">
 <label>Title<input autofocus name="title" maxlength="160" required placeholder="Note title" value="${esc(n?.title||(body?'Daily summary · '+format(today()):''))}"></label>
 <label>Note<textarea rows="8" name="body" maxlength="20000" placeholder="Write something...">${esc(n?.body||body)}</textarea></label>
 <label>Project<select name="project">${projectOptions(n?.project||'')}</select></label>
 ${footer(n?'Save changes':'Save note',n?'delete-note':'',n?.id)}</form>`)
}
function logEditor(u){
 draft=u;dialog('log',u?'Edit update':'Add update',`<form id="logform" class="edit"><label>Work update<textarea rows="5" required autofocus name="text" maxlength="5000" placeholder="What changed?">${esc(u?.text)}</textarea></label>
 <label>Project<select name="project">${projectOptions(u?.project||'')}</select></label>
 ${footer(u?'Save changes':'Add update',u?'delete-log':'',u?.id)}</form>`)
}
function focusEditor(id='',minutes=0){
 const active=s.timer.end||s.timer.remaining!==s.timer.minutes*60
 dialog('focus','Focus timer',`<form id="focusform" class="edit"><label>Task<select name="task">${choices([['','Open focus session'],...s.tasks.filter(t=>!t.done).sort(rank).map(t=>[t.id,t.title])],id||s.timer.task)}</select></label>
 <label>Minutes<input required type="number" name="minutes" value="${minutes||s.timer.minutes}" min="1" max="180"></label>
 <small>${active?'Starting a new timer will reset your current session.':'Keep Nova open to get a reminder when your session ends.'}</small>${footer(active?'Restart focus':'Start focus')}</form>`,'','compact')
}
function searchList(q=''){
 const match=x=>x.toLowerCase().includes(q.trim().toLowerCase())
 const rows=[]
 const groups=[['Tasks','task','CircleCheckBig',[...s.tasks].sort(rank).map(t=>[t.id,t.title,when(t),t.notes])],['Projects','nav','Folder',s.projects.map(p=>['proj-'+p.id,p.name,''])],['Notes','note','NotebookPen',s.notes.map(n=>[n.id,n.title,'',n.body])],['Updates','log','Activity',s.updates.map(u=>[u.id,u.text,stamp(u.at)])]]
 for(const [heading,action,glyph,items] of groups){
  const list=items.filter(([,n,,body])=>match(n+' '+(body||''))).slice(0,q?30:4)
  if(list.length)rows.push('<h3>'+heading+'</h3>'+list.map(([id,name,sub])=>btn(action,name,icon(glyph,17)+'<span class="truncate">'+esc(name)+'</span><small>'+esc(sub)+'</small>','searchitem',id)).join(''))
 }
 return rows.join('')||empty('Search','No results','Try another word or phrase.')
}
function alerts(){
 const timed=s.tasks.filter(t=>!t.done&&(t.date<today()||t.date===today()&&t.time)).sort(sortTime)
 dialog('alerts','Notifications',`<div class="alerts"><h3>Due today & overdue</h3>${timed.map(t=>btn('task',t.title,icon('AlarmClock',17)+'<span class="truncate">'+esc(t.title)+'</span><small>'+when(t)+'</small>','searchitem',t.id)).join('')||'<small>You’re all caught up.</small>'}<h3>Latest updates</h3>${updatesList(s.updates.slice(0,4))}${go('settings','Reminder settings','link')}</div>`)
 s.read=Date.now();save();shell()
}

async function checkModel(){
 if(loading)return
 let available='unavailable'
 try{if(window.LanguageModel)available=await LanguageModel.availability(modelOptions)}catch{}
 modelStatus=({available:'Local model ready.',downloadable:'Available for download on this device.',downloading:'A model download is in progress.'})[available]||'No compatible model detected. Try a supported desktop browser. The local planner is still available.'
 if($('#model-status')){$('#model-status').textContent=modelStatus;$('#modelbtn').disabled=available==='unavailable'&&!s.model}
}
let modelAbort=null
async function changeModel(){
 if(s.model){s.model=false;pending?.abort();changed('Language model disabled');return}
 if(loading)return
 loading=true;modelAbort=new AbortController()
 function progress(text){modelStatus=text;if($('#model-status'))$('#model-status').textContent=text}
 $('#modelbtn').disabled=true;progress('Preparing model…')
 try{
  const session=await LanguageModel.create({...modelOptions,signal:modelAbort.signal,monitor(m){m.addEventListener('downloadprogress',e=>progress('Downloading · '+Math.round(e.loaded*100)+'%'))}})
  session.destroy();s.model=true;toast('Local model enabled');save()
 }catch{toast('Model unavailable. Nova planner is still active.')}
 finally{modelAbort=null;loading=false;if(view==='settings')render()}
}
function addNote(title,body,project=''){
 const n={id:uid(),title,body,project,pinned:false,at:Date.now()};s.notes.unshift(n);log('Saved “'+title+'”','note',project);return n
}
function addTask(t){s.tasks.unshift(t);log('Added “'+t.title+'”','task',t.project)}
async function ask(q,spoken=false){
 q=q.trim()
 if(pending){toast('Wait for Nova or stop the current reply');return}
 if(!q){navigate('chat');return}
 baseChat=''
 const a=voice?await voice.prepare(q,s,spoken):answer(q,s)
 s.chat.push({role:'user',text:q})
 if(a.task)addTask(a.task)
 if(a.memory)s.memory.unshift({id:uid(),text:a.memory})
 if(a.note)addNote(a.note.split('\n')[0].slice(0,70),a.note)
 if(a.update)log(a.update)
 if(a.generative&&(voice||s.model)){
  const controller=new AbortController();pending=controller;save();navigate('chat')
  const timeout=setTimeout(()=>controller.abort(),135000)
  try{
   if(voice)Object.assign(a,await voice.generate(q,s.chat.slice(-5,-1),controller.signal))
   else{a.text=await generate(q,s,controller.signal);a.generative=false}
  }
  catch{a.text=controller.signal.aborted?'Generation stopped.':'I couldn’t start the local language model. Check Settings. The built-in planner is ready.'}
  finally{clearTimeout(timeout)}
  if(pending!==controller)return
  pending=null
 }
 s.chat.push({role:'nova',text:a.text,source:a.source,taskId:a.task?.id,next:a.next,slots:a.slots,report:a.report,setup:!!a.generative})
 s.chat=s.chat.slice(-160);save()
 if(!voice&&view!=='chat'&&a.generative&&s.model){toast('Nova replied','nav','Open','chat');return}
 navigate(a.view||'chat')
 if(a.edit)editor(a.edit)
 if(a.complete)confirmBox('Complete task?',a.text,'toggle',a.complete,'Complete')
 if(a.focus)focusEditor('',a.focus)
 return a
}
function updateTask(id){
 const t=task(id);if(!t)return
 complete(s,t);t.sample=false
 log((t.done?'Completed':'Reopened')+' “'+t.title+'”',t.done?'done':'task',t.project)
 const fromChat=modal==='confirm'&&view==='chat'
 if(fromChat)s.chat.push({role:'nova',text:(t.done?'Completed':'Reopened')+' “'+t.title+'”.',taskId:id})
 changed();toast(t.done?(t.repeat==='none'?'Task completed':'Task completed. Next occurrence scheduled.'):'Task reopened','toggle','Undo',id)
}
function addStep(){const el=$('#stepinput');if(el.value.trim()){steps.push({title:el.value.trim(),done:false});el.value='';$('#steps').innerHTML=stepList()}el.focus()}
function notify(text){
 toast(text)
 if(desktop){if(s.reminders){desktop.notify(text);voice?.remind(text)}return}
 if(s.reminders&&'Notification' in window&&Notification.permission==='granted'){try{new Notification('Nova',{body:text,icon:'assets/icon192.png'})}catch{navigator.serviceWorker?.getRegistration().then(r=>r?.showNotification('Nova',{body:text,icon:'assets/icon192.png'}))}}
}
function resetTimer(){s.timer.end=0;s.timer.remaining=s.timer.minutes*60;save();render()}
function checkTimer(){
 const t=s.timer
 if(t.end&&!focusTime()){
  const item=task(t.task),text=t.minutes+' min focus session completed'+(item?' · '+item.title:'')
  t.end=0;t.remaining=t.minutes*60;log(text,'focus',item?.project||'');save();if(view==='home'||view==='updates')render();notify(text)
 }
 if($('#countdown'))$('#countdown').textContent=countdown()
}
let lastMinute=0
function tick(){
 checkTimer()
 const now=Date.now()
 if(Math.floor(now/60000)===lastMinute)return
 lastMinute=Math.floor(now/60000)
 if(day!==today()){day=selected=today();if(!D.open)render()}
 const due=s.tasks.filter(t=>{
  if(t.done||t.sample||!t.time||s.seen[t.id]===t.date+t.time)return false
  const elapsed=now-new Date(t.date+'T'+t.time);return elapsed>=0&&elapsed<5*60*1000
 })
 if(due.length){
  due.forEach(t=>{s.seen[t.id]=t.date+t.time;log('Due now · '+t.title,'reminder',t.project)})
  save();shell();notify('Due now · '+due.map(t=>t.title).join(', '))
 }
}
async function importData(file){
 if(!file)return
 try{
  const data=JSON.parse(await file.text());if(!validBackup(data))throw Error()
  backup=data;confirmBox('Restore this backup?',plural(data.tasks.length,'task')+' and '+plural(data.notes.length,'note')+' will replace this workspace, including its history.'+(dbInfo.folder?' This will also update your connected database.':''),'restore','','Restore backup')
 }catch{toast('Could not read this Nova backup. Choose a valid JSON file.')}
}
function exportData(){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([JSON.stringify(s,null,2)],{type:'application/json'}));link.download='Nova-backup-'+today()+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000)
}
document.addEventListener('click',async e=>{
 if(e.target===D){const r=D.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)hide();return}
 const element=e.target.closest('button[data-action]');if(!element)return
 const {action:a,id}=element.dataset
 if(element.closest('#notice'))$('#notice').classList.remove('on')
 switch(a){
 case 'close':reviewFile=null;hide();break
 case 'native-open':case 'native-change':case 'native-backup':case 'native-import':case 'native-retry':if(desktop)await desktopFiles(a);break
 case 'db-settings':navigate('settings');$('#db-panel')?.scrollIntoView({block:'nearest'});break
 case 'db-folder':case 'db-unlink':case 'db-resume':case 'db-download':case 'db-confirm':case 'db-import':await handleDB(a);break
 case 'menu':if(matchMedia('(max-width: 920px)').matches){menuOpen=!menuOpen;$('#layout').classList.toggle('mobile-open',menuOpen)}else $('#layout').classList.toggle('collapsed');break
 case 'nav':navigate(id);break
 case 'search':dialog('search','Search',`<div class="filterbox">${icon('Search',18)}<input autofocus id="searchfield" placeholder="Search tasks, projects, notes and updates..." aria-label="Search"></div><div id="results">${searchList()}</div>`);break
 case 'alerts':alerts();break
 case 'add':editor(newTask({date:id||(view==='calendar'?selected:today()),project:projectID}));break
 case 'task':if(task(id))editor(task(id));break
 case 'task-options':dialog('display','Today’s tasks',`<div class="setting"><b>Show completed tasks</b>${btn('show-done','Show completed tasks',showDone?'On':'Off',showDone?'primary':'secondary')}</div><div class="setting">View overdue and upcoming work ${go('tasks','My tasks','link')}</div>`,'','compact');break
 case 'show-done':showDone=!showDone;hide();render();break
 case 'overdue':navigate('tasks');filter='late';render();break
 case 'toggle':updateTask(id);break
 case 'delete-task':confirmBox('Delete task?','“'+task(id).title+'” will be removed.','remove-task',id);break
 case 'remove-task':log('Deleted “'+task(id).title+'”','task',task(id).project);s.tasks=s.tasks.filter(t=>t.id!==id);changed('Task deleted');break
 case 'step':steps[id].done=!steps[id].done;$('#steps').innerHTML=stepList();break
 case 'remove-step':steps.splice(Number(id),1);$('#steps').innerHTML=stepList();break
 case 'add-step':addStep();break
 case 'filter':filter=id;render();break
 case 'day':selected=id;render();break
 case 'week':selected=shift(selected,Number(id)*7);render();break
 case 'open-calendar':{const d=selected;navigate('calendar');selected=d;render();break}
 case 'month':{const d=dateOf(selected.slice(0,7)+'-01');d.setMonth(d.getMonth()+Number(id));selected=key(d);render();break}
 case 'project':projectEditor(project(id));break
 case 'delete-project':confirmBox('Delete project?','Its tasks, notes and updates will be kept without a project.','remove-project',id);break
 case 'remove-project':
  s.projects=s.projects.filter(p=>p.id!==id);for(const item of [...s.tasks,...s.updates,...s.notes])if(item.project===id)item.project=''
  projectID='';changed('Project deleted');break
 case 'note':noteEditor(s.notes.find(n=>n.id===id));break
 case 'pin':{const n=s.notes.find(n=>n.id===id);n.pinned=!n.pinned;n.sample=false;changed();break}
 case 'delete-note':confirmBox('Delete note?','This note will be permanently removed.','remove-note',id);break
 case 'remove-note':s.notes=s.notes.filter(n=>n.id!==id);changed('Note deleted');break
 case 'log':logEditor(s.updates.find(u=>u.id===id));break
 case 'delete-log':confirmBox('Delete update?','This removes the log entry. Tasks and notes will stay as they are.','remove-log',id);break
 case 'remove-log':s.updates=s.updates.filter(u=>u.id!==id);changed('Update removed');break
 case 'focus':focusEditor();break
 case 'start-next':focusEditor(id);break
 case 'play':if(s.timer.end){s.timer.remaining=focusTime();s.timer.end=0}else s.timer.end=Date.now()+s.timer.remaining*1000;changed();break
 case 'reset':resetTimer();break
 case 'ask':ask(id);break
 case 'apply-plan':{
   const m=s.chat[id]
   if(!applicable(m.slots,s)){toast('Your calendar changed. Ask Nova for a fresh plan.','ask','Replan','Plan my day');break}
   for(const slot of m.slots){const t=task(slot.id);t.time=slot.time;t.sample=false}
   const text='Scheduled '+plural(m.slots.length,'task')+' on your calendar.'
   m.applied=true;s.chat.push({role:'nova',text});log(text,'task');changed(text);break
  }
 case 'prefill':$('#chatinput').value=baseChat=id;$('#chatinput').focus();break
 case 'copy':try{await navigator.clipboard.writeText(s.chat[id].text);toast('Copied to clipboard')}catch{toast('Select the message to copy it manually')}break
 case 'save-summary':noteEditor(null,s.chat[id].text);break
 case 'stop-model':pending?.abort();break
 case 'clear-chat':confirmBox('Clear chat?','Remove all conversation messages. Saved memories, tasks and notes will stay.','remove-chat','','Clear chat');break
 case 'remove-chat':pending?.abort();pending=null;s.chat=[];baseChat='';changed('Chat cleared');break
 case 'memory':dialog('memory','New memory',`<form class="edit" id="memoryform"><label>Remember this<textarea required autofocus maxlength="600" rows="4" name="text"></textarea></label>${footer('Remember')}</form>`,'','compact');break
 case 'forget':s.memory=s.memory.filter(m=>m.id!==id);changed('Memory removed');break
 case 'model':changeModel();break
 case 'reminders':
  if(s.reminders){s.reminders=false;changed('Desktop reminders off');break}
  if(desktop){s.reminders=true;changed('Desktop reminders on');break}
  try{if(await Notification.requestPermission()==='granted'){s.reminders=true;changed('Desktop reminders on')}else toast('Allow notifications in your browser settings')}catch{toast('Desktop notifications unavailable in this browser')}
  break
 case 'install':if(installEvent){await installEvent.prompt();installEvent=null;render()}break
 case 'clear-samples':confirmBox('Remove sample data?','Only untouched sample items will be removed. Your own entries and any samples you edited will stay.','remove-samples','','Remove samples');break
 case 'remove-samples':clearSamples(s);changed('Sample data removed');break
 case 'export':exportData();break
 case 'import':$('#backup').value='';$('#backup').click();break
 case 'restore':
  if(!backup)return
  pending?.abort();pending=null;modelAbort?.abort()
  backup.model=false;backup.reminders=false
  if(desktop){
   if(saveDesktop(backup,true)){
    s=backup;backup=null;baseChat='';navigate('home');toast('Backup restored')
   }else hide()
   break
  }
  try{localStorage.setItem(STORE,JSON.stringify(backup));storageOK=true;$('#warning')?.remove()}catch{hide();toast('Not enough storage to restore. Your workspace is unchanged.');return}
  s=backup;s._savedAt=0;backup=null;baseChat='';save();navigate('home');toast('Backup restored');break
 }
})
document.addEventListener('submit',e=>{
 e.preventDefault()
 const form=e.target,v=Object.fromEntries(new FormData(form))
 for(const k in v)v[k]=v[k].trim()
 for(const el of form.querySelectorAll('[required]'))if(!el.value.trim()){el.setCustomValidity('Enter a value');el.reportValidity();return}
 switch(form.id){
 case 'hero':case 'chat':ask(v.ask);break
 case 'taskform':{
  if(v.step)steps.push({title:v.step,done:false})
  const updated={...draft,title:v.title,notes:v.notes,time:v.time,date:v.date,repeat:v.repeat,duration:Number(v.duration),priority:Number(v.priority),project:v.project,steps,edited:true,sample:false}
  const old=task(updated.id)
  if(old){Object.assign(old,updated);log('Updated “'+old.title+'”','task',old.project)}else addTask(updated)
  if(view==='calendar')selected=updated.date
  if(view==='tasks'&&(!old||!taskRows().includes(updated.id))){filter='all';query='';if(projectID&&updated.project!==projectID)projectID=''}
  if(view==='chat')s.chat.push({role:'nova',text:(old?'Updated':'Added')+' “'+updated.title+'” · '+when(updated),taskId:updated.id})
  changed();toast((old?'Saved':'Created')+' · '+when(updated),'task','View',updated.id);break
 }
 case 'projectform':
  if(s.projects.some(p=>p.id!==draft?.id&&p.name.toLowerCase()===v.name.toLowerCase())){form.elements.name.setCustomValidity('Choose a different name');form.elements.name.reportValidity();return}
  if(draft)Object.assign(draft,{...v,sample:false});else s.projects.push({id:uid(),...v})
  changed(draft?'Project saved':'Project created');break
 case 'noteform':
  if(draft){Object.assign(draft,{...v,at:Date.now(),sample:false});log('Edited “'+draft.title+'”','note',v.project)}else addNote(v.title,v.body,v.project)
  changed('Note saved');break
 case 'logform':if(draft)Object.assign(draft,{...v,sample:false});else log(v.text,'log',v.project);changed('Update saved');break
 case 'focusform':s.timer={minutes:Number(v.minutes),task:v.task,remaining:v.minutes*60,end:Date.now()+v.minutes*60000};save();navigate('home');$('.focus').scrollIntoView({block:'nearest'});toast('Focus session started');break
 case 'profile':s.name=v.name;changed('Profile saved');break
 case 'memoryform':s.memory.unshift({id:uid(),text:v.text});changed('Memory saved');break
 }
})
document.addEventListener('input',e=>{
 const el=e.target;el.setCustomValidity?.('')
 if(el.id==='query'){query=el.value;$('#taskrows').innerHTML=taskRows()}
 if(el.id==='searchfield')$('#results').innerHTML=searchList(el.value)
 if(el.id==='chatinput')baseChat=el.value
})
document.addEventListener('change',e=>{
 if(e.target.id==='sort'){order=e.target.value;$('#taskrows').innerHTML=taskRows()}
 if(e.target.id==='backup')importData(e.target.files[0])
 if(e.target.id==='db-upload')openDBFile(e.target.files[0])
})
document.addEventListener('keydown',e=>{
 if(!s||!$('.searchbox'))return
 if(e.key==='Escape'&&!D.open){menuOpen=false;$('#layout').classList.remove('mobile-open')}
 if(e.key==='Enter'&&e.target.id==='stepinput'){e.preventDefault();addStep()}
 if(e.key==='Enter'&&e.target.id==='searchfield'){e.preventDefault();$('#results button')?.click()}
 if(D.open)return
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('.searchbox').click()}
 else if(e.key==='n'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.target.closest('textarea,input,select'))$('.newtask').click()
})
D.addEventListener('cancel',()=>{modal=''})
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;if(view==='settings'&&!D.open)render()})
window.addEventListener('storage',e=>{if(s&&e.key===STORE&&e.newValue){try{const other=JSON.parse(e.newValue);if(validBackup(other)&&JSON.stringify(other)!==JSON.stringify(s)){
 const collection=({project:'projects',task:'tasks',note:'notes',log:'updates'})[modal]
 if(D.open&&draft?.id&&collection){
  const before=s[collection].find(x=>x.id===draft.id),after=other[collection].find(x=>x.id===draft.id)
  if(before&&JSON.stringify(before)!==JSON.stringify(after)){hide();toast('This item changed in another tab. Reopen it to edit.')}
  else if(after&&modal!=='task')draft=after
 }else if(D.open&&modal==='confirm'){hide();toast('Workspace updated in another tab. Please review the change.')}
 s=other;if(projectID&&!project(projectID))projectID=''
 if(!document.activeElement?.closest('#profile'))render()
 }}catch{}}})
document.addEventListener('visibilitychange',()=>{if(s&&!document.hidden&&$('#main').childElementCount)tick()})
setupDatabase()
if('serviceWorker' in navigator)if(!desktop)navigator.serviceWorker.register('./sw.js').catch(()=>{})

