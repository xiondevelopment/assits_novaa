export const uid=()=>crypto.randomUUID()
export const pad=n=>String(n).padStart(2,'0')
export const key=(d=new Date())=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
export const dateOf=d=>new Date(d+'T12:00:00')
export function shift(date,n){let d=dateOf(date);d.setDate(d.getDate()+n);return key(d)}
export const format=(d,options={month:'short',day:'numeric'})=>dateOf(d).toLocaleDateString('en-US',options)
export const today=()=>key()
export const label=d=>d===today()?'Today':d===shift(today(),1)?'Tomorrow':d===shift(today(),-1)?'Yesterday':format(d,{month:'short',day:'numeric',...(d.slice(0,4)!==today().slice(0,4)?{year:'numeric'}:{})})
export const monday=d=>shift(d,-((dateOf(d).getDay()+6)%7))
export const timeString=t=>!t?'':(Number(t.slice(0,2))%12||12)+':'+t.slice(3,5)+(Number(t.slice(0,2))<12?' AM':' PM')
export const timeNow=(d=new Date())=>pad(d.getHours())+':'+pad(d.getMinutes())
export const timeEnd=t=>timeString(timeNow(new Date(+new Date(t.date+'T'+t.time)+Number(t.duration)*60000)))
export const when=t=>label(t.date)+(t.time?' at '+timeString(t.time):'')
export const due=t=>t.date+(t.time||'24:00')
export const sortTime=(a,b)=>due(a).localeCompare(due(b))
export const prioritySort=(a,b)=>a.priority-b.priority||sortTime(a,b)
export const rank=(a,b)=>Number(a.done)-Number(b.done)||a.date.localeCompare(b.date)||prioritySort(a,b)
export const plural=(n,term)=>n+' '+term+(n===1?'':'s')
export const validDate=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&key(dateOf(d))===d
export const newTask=(changes={})=>({id:uid(),title:'',project:'',date:today(),time:'',duration:30,priority:2,repeat:'none',done:false,notes:'',steps:[],...changes})
export const colors={blue:['#457de9','#edf3ff','#285ec9'],purple:['#9771ef','#f2eeff','#7347c9'],orange:['#f39943','#fff2e4','#a85b13'],green:['#33b887','#e7f8f1','#137653'],rose:['#e56588','#ffeff4','#b3375c'],teal:['#0eaca9','#e1f8f7','#087371'],slate:['#97a4b6','#eff2f6','#506074']}
export const priorities=['','High','Medium','Low']
export function sample(){
 const d=today(),y=shift(d,-1),stamp=Date.now()
 const projects=[['work','Work','blue'],['studio','Studio','purple'],['outreach','Outreach','orange'],['me','Personal','green']].map(([id,name,color])=>({id,name,color,sample:true}))
 let tasks=[
 ['Follow up on client requests','work',1,'10:00',30],
 ['Review homepage mockups','studio',1,'11:30',60],
 ['Draft the monthly newsletter','outreach',2,'14:00',45],
 ['Evening workout','me',3,'18:00',45],
 ['Check emails and messages','work',2,'',15,true],
 ['Plan the day','me',3,'',15,true],
 ['Test the new homepage','studio',2,'11:00',60,false,1],
 ['Plan next week’s posts','outreach',2,'15:00',30,false,2],
 ['Review weekly goals','me',2,'16:30',30,false,3],
 ['Prepare for the team meeting','work',1,'11:00',45,false,4]
 ].map(([title,project,priority,time,duration,done=false,offset=0])=>newTask({title,project,priority,time,duration,done,date:shift(d,offset),sample:true,completed:done?stamp:0}))
 const updates=[['Completed “Check emails and messages”','work','done'],['Completed “Plan the day”','me','done'],['Saved a note about the homepage','studio','note']].map(([text,project,type],i)=>({id:uid(),text,project,type,at:stamp-60000*[5,18,120][i],sample:true}))
 const notes=[{id:uid(),title:'Homepage checklist',body:'Check the mobile layout, test keyboard navigation and verify the contact form.',project:'studio',at:stamp-7200000,pinned:false,sample:true}]
 return {version:1,name:'Alex Morgan',tasks,projects,updates,notes,memory:[],chat:[],timer:{minutes:25,remaining:1500,end:0,task:''},read:0,seen:{},model:false,reminders:false,samples:true}
}
export function complete(state,t){
 t.done=!t.done;t.completed=t.done?Date.now():0
 if(t.done&&t.repeat!=='none'&&!state.tasks.some(x=>x.parent===t.id)){
  const next=shift(t.date,t.repeat==='daily'?1:7)
  state.tasks.push({...t,id:uid(),date:next,done:false,parent:t.id,completed:0,steps:t.steps.map(x=>({...x,done:false}))})
 }
 if(!t.done)state.tasks=state.tasks.filter(x=>x.parent!==t.id||x.done||x.edited)
}
export function clearSamples(s){
 for(const col of ['tasks','notes','updates'])s[col]=s[col].filter(x=>!x.sample)
 s.projects=s.projects.filter(p=>!p.sample||[...s.tasks,...s.notes,...s.updates].some(x=>x.project===p.id))
 s.samples=false
}
export function validBackup(x){
 const str=s=>typeof s==='string',id=v=>str(v)&&/^[a-zA-Z0-9_-]{1,64}$/.test(v),num=n=>Number.isFinite(n)&&n>=0
 const items=(a,f)=>Array.isArray(a)&&a.every(v=>v&&id(v.id)&&f(v))&&new Set(a.map(v=>v.id)).size===a.length
 return x&&x.version===1&&str(x.name)&&x.name.trim()&&items(x.projects,p=>str(p.name)&&Object.hasOwn(colors,p.color))
 &&items(x.tasks,t=>str(t.title)&&str(t.notes)&&str(t.project)&&validDate(t.date)&&(!t.time||/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time))&&[1,2,3].includes(t.priority)&&['none','daily','weekly'].includes(t.repeat)&&num(t.duration)&&Array.isArray(t.steps)&&t.steps.every(s=>str(s.title)))
 &&items(x.notes,n=>str(n.title)&&str(n.body)&&num(n.at)&&str(n.project))&&items(x.updates,u=>str(u.text)&&str(u.type)&&num(u.at)&&str(u.project))&&items(x.memory,m=>str(m.text))
 &&Array.isArray(x.chat)&&x.chat.every(m=>str(m.text)&&['user','nova'].includes(m.role))&&num(x.timer?.minutes)&&num(x.timer?.remaining)&&num(x.timer?.end)&&x.seen&&typeof x.seen==='object'
}

