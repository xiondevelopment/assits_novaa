import {interpret,stripWake,isHindi,yes,no} from './commands.mjs'
import {answer} from './brain.mjs'
import {today,shift,timeString,complete} from './model.mjs'
const api=window.novaDesktop, call=api.voice
const $=q=>document.querySelector(q)
const microphone='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M9 22h6"/></svg>'
export async function initVoice({ask,toast,getState}){
 let cfg=await call('info'),status='',progress=-1,stream,ctx,work,audio,source,armed=false,idle=false,busy=false,epoch=0,deadline,follow=false,confirm=null
 let chunks=[],spoken=0,quiet=0,noise=.002
 function settings(){
  const option=(id,label)=>'<option value="'+id+'" '+(cfg.language===id?'selected':'')+'>'+label+'</option>'
  const toggle=(name,label)=>'<button type="button" class="'+(cfg[name]?'primary':'secondary')+'" data-voice="'+name+'" aria-label="'+label+'" aria-pressed="'+cfg[name]+'">'+(cfg[name]?'On':'Off')+'</button>'
  return `<section class="panel settings" id="voice-settings">
   <div class="nova-voice-title"><span class="orb"></span><div><h2>Voice &amp; AI</h2><p>Hindi · English · Hinglish</p></div><button type="button" class="primary" data-voice="mic">${microphone} Try voice</button></div>
   <div class="setting"><div><b>Speech language</b><p>For mixed speech, try Hinglish. Press Ctrl + Shift + Space to speak.</p></div>
   <select aria-label="Speech language" id="voice-language">${option('auto','Auto detect')+option('hi','हिन्दी')+option('en','English')+option('mix','Hinglish')}</select></div>
   <div class="setting"><div><b>Hey Nova</b><p>Keep the microphone on, including in the tray. Wake detection and transcription run on this PC. Say “Hey Nova”, wait for the cue, then speak. Anyone nearby can issue commands.</p></div>${toggle('wake','Hey Nova')}</div>
   <div class="setting"><div><b>Spoken replies</b><p>Use the built-in English and Hindi voices for voice commands and enabled reminders.</p></div>${toggle('read','Spoken replies')}</div>
   <div class="voice-examples"><b>Try saying</b><div>“Open calculator” &nbsp; · &nbsp; “आज का प्लान बताओ”</div><div>“Kal shaam paanch baje client ko call karna yaad dilana”</div><div>“Find file invoice” &nbsp; · &nbsp; “Create folder Receipts” &nbsp; · &nbsp; “Volume up”</div></div>
   <div class="setting"><div><b>Offline conversation</b><p>Use Qwen3 1.7B on your CPU for general questions. The planner, voice and PC commands already work offline.</p></div>
    ${cfg.installed?'<span class="good">Installed</span>':'<button type="button" class="secondary" data-voice="install">'+(progress<0?'Download 1.1 GB':'Cancel · '+progress+'%')+'</button>'}</div>
   <div class="setting"><div><b>Online conversation</b><p>When enabled, open-ended questions go to OpenAI using your API key. Audio stays local. API charges may apply. If unavailable, Nova tries the downloaded model.</p></div>
   ${cfg.hasKey?toggle('online','Online conversation'):''}</div>
   <form id="nova-key" autocomplete="off"><input type="password" aria-label="OpenAI API key" autocomplete="off" placeholder="${cfg.hasKey?'Key saved on this PC':'OpenAI API key · sk-…'}" maxlength="500" required><button class="secondary">Save &amp; enable</button>${cfg.hasKey?'<button type="button" class="link" data-voice="remove">Remove key</button>':''}</form>
   ${cfg.hasKey?'<div class="setting"><div><b>Include recent chat online</b><p>Also share the last four messages for follow-up questions. These may contain personal information.</p></div>'+toggle('context','Include recent chat online')+'</div>':''}
  </section>`
 }
 function paint(){
  const label=status||(stream?(idle?'Hey Nova on':'Listening…'):'Speak')
  for(const el of document.querySelectorAll('[data-voice="mic"]')){
   el.setAttribute('aria-label',label)
   el.classList.toggle('listening',!!stream||busy)
   const caption=el.querySelector('span')
   if(caption)caption.textContent=label
  }
  const chip=$('#voice-chip')
  if(chip){chip.hidden=!stream&&!busy&&!status;chip.querySelector('span').textContent=label}
 }
 function refresh(){
  const panel=$('#voice-settings')
  if(panel)panel.outerHTML=settings()
  paint()
 }
 const setStatus=value=>{status=value;paint()}
 function clear(){chunks=[];spoken=quiet=0}
 function release(){
  clearTimeout(deadline)
  stream?.getTracks().forEach(t=>t.stop());stream=null
  work?.disconnect();work=null
  ctx?.close().catch(()=>{});ctx=null;clear()
 }
 async function off(disable=true){
  ++epoch;armed=false;busy=false;follow=false;confirm=null
  release();source?.stop();source=null;call('cancel')
  if(disable&&cfg.wake)cfg=await call('configure',{wake:false})
  setStatus('');refresh()
 }
 function ready(){
  clear();busy=false;clearTimeout(deadline);idle=cfg.wake&&!follow
  if(!idle&&stream)deadline=setTimeout(()=>{
   if(spoken||busy)return
   follow=false;confirm=null
   if(cfg.wake){idle=true;setStatus('')}else{release();setStatus('')}
  },12000)
  setStatus('')
 }
 async function speakText(text,override=false){
  if(!cfg.read&&!override)return
  const token=epoch
  const plain=text.replace(/https?:\/\/\S+|[*#_~•✓]/g,' ').replace(/\s+/g,' ').trim().slice(0,540)
  if(!plain)return
  setStatus('Speaking…')
  try{
   audio??=new AudioContext()
   await audio.resume()
   const lang=/[\u0900-\u097f]/.test(plain)?'hi':'en'
   const data=await call('speak',{lang,text:plain})
   if(epoch!==token)return
   const buf=audio.createBuffer(1,data.samples.length,data.sampleRate)
   buf.copyToChannel(data.samples,0)
   source=audio.createBufferSource();source.buffer=buf;source.connect(audio.destination)
   await new Promise(done=>{source.onended=done;source.start()})
   source=null
  }catch{toast('Audio playback failed. Check the output device.')}
 }
 async function segment(pcm){
  const token=epoch
  busy=true;clearTimeout(deadline)
  if(!idle)setStatus('Transcribing…')
  try{
   const hit=await call('hear',{pcm,idle})
   if(epoch!==token||!hit)return
   const q=stripWake(hit.text.replace(/^(?:pane over|pay nova|hey nover|hey no va|hey noah)[, ]+/i,''))
   if(hit.wake&&(!q||/^(?:hey|hello|hi|nova|नोवा|हे)$/i.test(q))){
    follow=true;idle=false
    if(cfg.read)await speakText(['hi','mix'].includes(cfg.language)?'जी, बोलिए।':'Yes?')
    return
   }
   if(!q){toast('I didn’t catch that. Try speaking again.');return}
   if($('#dialog')?.open){toast('Finish the open dialog before speaking.');return}
   setStatus('Thinking…');idle=false;follow=false
   const reply=await ask(q,true)
   if(token!==epoch)return
   if(reply?.off){await off();return}
   follow=!!confirm||cfg.wake
   if(reply)await speakText(reply.spoken||reply.text)
  }catch{if(epoch===token){toast('Voice failed. Check the microphone and Windows runtime.');await off()}}
  finally{
   if(epoch===token){
    await new Promise(r=>setTimeout(r,300))
    if(epoch===token){if(!cfg.wake&&!follow)release();ready()}
   }
  }
 }
 function capture(frame){
  if(busy||!stream)return
  let sum=0
  for(const n of frame)sum+=n*n
  const rms=Math.sqrt(sum/frame.length)/32768
  const voiced=rms>Math.max(.008,Math.min(.065,noise*3.2))
  chunks.push(frame)
  if(voiced){spoken++;quiet=0}
  else if(spoken)quiet++
  else{noise=noise*.97+rms*.03;if(chunks.length>10)chunks.shift()}
  if(quiet>=23||chunks.length>=700){
   if(spoken>=6){
    const pcm=new Int16Array(chunks.length*512)
    chunks.forEach((c,i)=>pcm.set(c,i*512))
    clear();segment(pcm)
   }else clear()
  }
 }
 async function start(standby=false){
  if(armed||stream||busy){await off();return}
  const token=++epoch;armed=true
  setStatus('Starting…')
  try{
   const input=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,noiseSuppression:true,echoCancellation:true,autoGainControl:true},video:false})
   if(token!==epoch){input.getTracks().forEach(t=>t.stop());return}
   stream=input
   ctx=new AudioContext({sampleRate:16000})
   await ctx.audioWorklet.addModule('capture.mjs')
   if(token!==epoch)return
   work=new AudioWorkletNode(ctx,'nova-capture')
   ctx.createMediaStreamSource(input).connect(work);work.connect(ctx.destination)
   work.port.onmessage=e=>capture(e.data)
   input.getAudioTracks()[0].onended=()=>off()
   await ctx.resume()
   follow=!standby;ready()
  }catch{await off();toast('Could not start audio. Allow desktop microphone access in Windows Settings.')}
  finally{armed=false}
 }
 async function mic(){
  if(stream&&idle&&!busy){follow=true;ready();return}
  if(busy||source||stream||armed){await off();return}
  await start()
 }
 const button=compact=>'<button type="button" class="nova-mic '+(compact?'compact':'')+'" data-voice="mic" aria-label="Speak" title="Speak · Ctrl + Shift + Space">'+microphone+(compact?'':'<span>Speak</span>')+'</button>'
 document.body.insertAdjacentHTML('beforeend','<div id="voice-chip" role="status" hidden>'+microphone+'<span></span><button type="button" data-voice="off" aria-label="Stop voice">Stop</button></div>')
 document.addEventListener('click',async event=>{
  const el=event.target.closest('[data-voice]')
  if(!el)return
  const id=el.dataset.voice
  try{
   if(id==='mic')return await mic()
   if(id==='off')return await off()
   if(id==='replay'&&!busy){
    busy=true
    await speakText(getState().chat[Number(el.dataset.index)]?.text||'',true)
    ready();return
   }
   if(id==='install'){
    if(progress>=0){await call('cancelInstall');return}
    progress=0;refresh()
    try{cfg=await call('install');toast('Offline conversation is ready.')}
    catch{toast('Download stopped. Check your connection and disk space.')}
    finally{progress=-1;refresh()}
    return
   }
   if(id==='wake'&&cfg.wake)return await off()
   if(!['online','context','read','wake','remove'].includes(id))return
   cfg=await call('configure',{[id]:!cfg[id]})
   if(id==='wake'){if(stream)ready();else await start(true)}
   refresh()
  }catch{toast('Could not update voice settings.')}
 })
 document.addEventListener('change',async e=>{
  if(e.target.id==='voice-language'){cfg=await call('configure',{language:e.target.value});refresh()}
 })
 document.addEventListener('submit',async e=>{
  if(e.target.id!=='nova-key')return
  e.preventDefault()
  const field=e.target.querySelector('input')
  try{cfg=await call('configure',{key:field.value.trim(),online:true});refresh();toast('Online conversation enabled.')}
  catch{field.value='';toast('Could not store that key. Check the key and Windows account.')}
 })
 api.onVoice((event,n)=>{
  if(event==='off')off()
  if(event==='mic')mic()
  if(event==='progress'){progress=n;const el=$('[data-voice="install"]');if(el)el.textContent='Cancel · '+n+'%'}
 })
 if(cfg.wake)start(true)
 async function prepare(q,state,spoken){
  const hi=cfg.language==='hi'||cfg.language==='mix'||(cfg.language==='auto'&&isHindi(q))
  const say=(en,hindi)=>hi?hindi:en
  const pending=confirm;confirm=null
  if(pending&&Date.now()<pending.until){
   if(no(q))return {text:say('Cancelled.','रद्द कर दिया।')}
   if(yes(q)&&pending.state===state)return await pending.run()
  }
  function check(text,run){
   confirm={run,state,until:Date.now()+90000}
   return {text:text+say(' Say yes or cancel.',' हाँ या नहीं बोलिए।')}
  }
  const c=interpret(q)
  if(c.type==='off')return {text:say('Microphone off.','माइक बंद है।'),off:true}
  if(c.type==='view')return {view:c.id,text:say('Opened '+c.id+'.','खोल दिया।')}
  if(c.type==='greet')return {text:say('Hello! What can I help you with?','नमस्ते! मैं आपकी क्या मदद कर सकती हूँ?')}
  if(c.type==='clock')return {text:new Date().toLocaleString(hi?'hi-IN':'en-IN',{dateStyle:'full',timeStyle:'short'})}
  if(c.type==='timer'){
   state.timer=c.minutes?{minutes:c.minutes,remaining:c.minutes*60,end:Date.now()+c.minutes*60000,task:''}:{...state.timer,end:0,remaining:state.timer.minutes*60}
   return {text:c.minutes?say('Started a '+c.minutes+' minute timer.',c.minutes+' मिनट का टाइमर शुरू कर दिया।'):say('Timer stopped.','टाइमर बंद कर दिया।')}
  }
  if(c.type==='pc'){
   const run=async()=>{
    try{
     const result=await call('pc',c)
     if(c.id==='find')return {text:result?say('Found ','मिल गया, ')+result:say('No match in the main folders.','मुख्य फ़ोल्डरों में फाइल नहीं मिली।')}
     return {text:c.id==='folder'?say('Folder created in Documents.','डॉक्यूमेंट्स में फ़ोल्डर बना दिया।'):say('Done.','कर दिया।')}
    }catch{return {text:say('I could not do that on this PC.','इस कंप्यूटर पर यह काम नहीं हो पाया।')}}
   }
   if(c.id==='folder')return check(say('Create “'+c.value+'” in Documents?','डॉक्यूमेंट्स में '+c.value+' फ़ोल्डर बनाऊँ?'),run)
   return await run()
  }
  const a=answer(c.query,state)
  if(a.generative)return a
  if(a.focus){state.timer={minutes:a.focus,remaining:a.focus*60,end:Date.now()+a.focus*60000,task:''};return {text:say('Focus started.','फोकस टाइमर चालू है।')}}
  if(a.complete&&(spoken||hi))return check(say(a.text,'क्या मैं इस काम को पूरा मान लूँ?'),()=>{
   const task=state.tasks.find(t=>t.id===a.complete)
   if(task&&!task.done){complete(state,task);task.sample=false;return {text:say('Task completed.','काम पूरा हो गया।')}}
   return {text:say('That task changed.','काम बदल गया है।')}
  })
  if((a.edit||a.task)&&(spoken||hi)){
   const t=a.edit||a.task
   if(!t.title)return {text:say('Say the task name and time.','काम का नाम और समय बताइए।')}
   if(/बजे|भजे|baje|bajey/i.test(q)&&!t.time)return {text:say('Please repeat with the time and AM or PM.','समय समझ नहीं आया। कृपया सुबह या शाम और समय के साथ दोहराएँ।')}
   const when=(t.date===today()?say('today','आज'):t.date===shift(today(),1)?say('tomorrow','कल'):t.date)+' '+timeString(t.time)
   const summary=t.title+', '+when
   return check((a.edit&&!state.tasks.some(x=>x.id===t.id)?say('Check for a duplicate or overlap. ','समय या काम दोबारा जाँच लें। '):'')+say('Save '+summary+'?',summary+' के लिए सेव करूँ?'),()=>{
    const existing=state.tasks.find(x=>x.id===t.id)
    if(existing)Object.assign(existing,t,{sample:false,edited:true})
    return {text:say('Saved '+summary+'.','सेव कर लिया। '+summary),task:existing?null:t}
   })
  }
  if(hi){
   if(a.note)a.text='नोट लिख लिया।'
   else if(a.memory)a.text='ठीक है, याद रखूँगी।'
   else if(a.update)a.text='अपडेट सेव कर लिया।'
   else if(/^(plan my day|show my tasks|daily summary)/.test(c.query)){
    const date=c.query.includes('tomorrow')?shift(today(),1):today()
    const tasks=state.tasks.filter(t=>t.date===date&&!t.done).sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'))
    const summary=(date===today()?'आज':'कल')+' के लिए '+tasks.length+' काम बाकी हैं। '+tasks.slice(0,4).map(t=>timeString(t.time)+' '+t.title).join('। ')
    a.spoken=summary;a.text=summary+(a.slots||a.report?'\n\n'+a.text:'')
   }else if(c.query==='what do you remember')a.text=state.memory.length?'मुझे याद है, '+state.memory.map(m=>m.text).join('। '):'अभी कुछ याद नहीं रखा है।'
  }
  return a
 }
 async function generate(q,context,signal){
  signal.addEventListener('abort',()=>call('cancel'),{once:true})
  const result=await call('chat',{q,context})
  if(result.setup){
   const hi=isHindi(q)||['hi','mix'].includes(cfg.language)
   return {text:(result.failure?result.failure+'. ':'')+(hi?'बातचीत के लिए सेटिंग्स में ऑफलाइन मॉडल डाउनलोड करें या ऑनलाइन एआई चालू करें।':'For open-ended questions, download the offline model or enable online chat in Voice & AI settings.'),generative:true}
  }
  return {text:result.text,source:result.source,generative:false}
 }
 return {button,settings,paint,prepare,generate,mode:()=>cfg.online?'Online AI · local fallback':cfg.installed?'Offline AI':'Offline planner',
   async remind(text){if(!busy&&cfg.read){busy=true;await speakText(text);ready()}}}
}
