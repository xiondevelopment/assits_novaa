import {join} from 'node:path'
import {spawn,fork} from 'node:child_process'
import {existsSync,createWriteStream,renameSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {createHash,randomUUID} from 'node:crypto'
import {Readable,Transform} from 'node:stream'
import {pipeline} from 'node:stream/promises'
const root=join(import.meta.dirname,'runtime')
const offlineName='Qwen3-1.7B-Q4_K_M.gguf'
const offlineHash='b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897'
export const chatFile=home=>join(home,'models',offlineName)
export async function installModel(home,progress,signal){
  const target=chatFile(home), temp=target+'.part'
  mkdirSync(join(home,'models'),{recursive:true})
  const response=await fetch('https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/d7f544eead698dbd1f15126ef60b45a1e1933222/'+offlineName,{signal})
  if(!response.ok)throw Error('Model download unavailable')
  const hash=createHash('sha256')
  let total=0,last=-1
  try {
    await pipeline(Readable.fromWeb(response.body),new Transform({transform(bytes,_,cb){
      total+=bytes.length
      if(total>1107409472)return cb(Error('Incorrect download size'))
      hash.update(bytes)
      const percent=Math.floor(total*100/1107409472)
      if(percent!==last)progress(last=percent)
      cb(null,bytes)
    }}),createWriteStream(temp),{signal})
    if(hash.digest('hex')!==offlineHash)throw Error('Download verification failed')
    renameSync(temp,target)
  } finally {rmSync(temp,{force:true})}
}
const speakers=new Map()
let next=0
export function speak(lang,text,pcm){
  if(!['hi','en','wake'].includes(lang)||typeof text!=='string'||!text.trim()||text.length>600)throw Error('Invalid speech input')
  let worker=speakers.get(lang)
  if(!worker){
    const proc=fork(join(import.meta.dirname,lang==='wake'?'listener.cjs':'speaker.cjs'),[lang],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},serialization:'advanced',windowsHide:true,silent:true})
    worker={proc,jobs:new Map()}
    speakers.set(lang,worker)
    proc.stdout.resume()
    if(process.env.NOVA_CHECK_SPEECH==='1')proc.stderr.pipe(process.stderr)
    else proc.stderr.resume()
    proc.on('message',m=>worker.jobs.get(m.id)?.(m))
    const stop=()=>{
      if(speakers.get(lang)===worker)speakers.delete(lang)
      for(const finish of worker.jobs.values())finish({error:true})
    }
    proc.on('exit',stop);proc.on('error',stop)
  }
  return new Promise((resolve,reject)=>{
    const id=++next
    const timeout=setTimeout(()=>worker.proc.kill(),45000)
    worker.jobs.set(id,m=>{
      clearTimeout(timeout);worker.jobs.delete(id)
      if(typeof m.match==='boolean')resolve(m.match)
      else if(!m.samples?.length) reject(Error('Voice unavailable'))
      else resolve({sampleRate:m.sampleRate,samples:m.samples})
    })
    worker.proc.send(lang==='wake'?{id,pcm}:{id,text})
  })
}
export function closeSpeech(){
  for (const {proc} of speakers.values()) proc.kill()
  speakers.clear()
}
function run(exe,args,input,signal,timeout,cwd){
  return new Promise((resolve,reject)=>{
    const child=spawn(exe,args,{cwd,windowsHide:true,shell:false,signal,timeout,stdio:['pipe','pipe','pipe']})
    const out=[]
    child.on('error',reject)
    child.stdout.on('data',chunk=>out.push(chunk))
    if(process.env.NOVA_CHECK_SPEECH==='1')child.stderr.pipe(process.stderr)
    else child.stderr.resume()
    child.stdin.on('error',()=>{})
    child.stdin.end(input)
    child.on('close',code=>code===0?resolve(Buffer.concat(out).toString('utf8').trim()):reject(Error('Engine failed to run')))
  })
}
function wave(pcm){
  if(!(pcm instanceof Int16Array)||pcm.length<1600||pcm.length>16000*30)throw Error('Invalid recording')
  const out=Buffer.alloc(44+pcm.byteLength)
  out.write('RIFF');out.writeUInt32LE(out.length-8,4);out.write('WAVEfmt ',8)
  out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(1,22)
  out.writeUInt32LE(16000,24);out.writeUInt32LE(32000,28);out.writeUInt16LE(2,32);out.writeUInt16LE(16,34)
  out.write('data',36);out.writeUInt32LE(pcm.byteLength,40)
  Buffer.from(pcm.buffer,pcm.byteOffset,pcm.byteLength).copy(out,44)
  return out
}
export async function transcribe(pcm,language,signal,exe=join(root,'asr',process.platform==='win32'?'whisper-cli.exe':'whisper-cli-linux')){
  const wav=wave(pcm)
  // Pass Hindi through a UTF-8 response file, independent of the Windows console code page.
  const decode=(lang,retry=false)=>{
    const n=Math.min(1500,Math.max(500,Math.ceil(pcm.length/320)+200))
    const args=lang==='hi'?[n>650?'@../../hi-long.args':'@../../hi.args']:
      ['-m','whisper.bin','-t','4','-nt','-np','-bs',retry?'3':'1','-bo',retry?'3':'1','-nf',...(lang==='en'&&!retry?['--prompt','Hey Nova. Hindi, English, Hinglish.']:[]),'-l',lang,'-ac',String(n),'-of','nova','-f','-']
    return run(exe,args,wav,signal,60000,join(root,'asr'))
  }
  let result=await decode(['hi','en'].includes(language)?language:'auto')
  if(pcm.length>34000&&/^(?:hey|hi|hello)[, ]+nova[.?! ]*$/i.test(result))result=await decode('en',true)||result
  if(language==='auto'&&/[\u0600-\u06ff\u0900-\u097f]/.test(result))result=await decode('hi')
  return result.replace(/\[[^\]]*\]|\([^)]*\)/g,'').replace(/\s+/g,' ').trim().slice(0,1800)
}
export const instructions=lang=>'You are Nova, a helpful female personal assistant. '+({hi:'Reply in Hindi using Devanagari.',mix:'Reply in conversational Hinglish with Hindi words in Devanagari and English words in Latin script.',en:'Reply in English.'}[lang]||'Reply in the language of the question. Use Devanagari for Hindi and mixed English and Hindi for Hinglish.')+' Use plain, natural speech, under 65 words. You cannot perform actions, access the web or control the PC. Never claim to have done so.'
export async function offlineChat(home,messages,lang,signal,exe=join(root,'chat',process.platform==='win32'?'llama-cli.exe':'llama-cli-linux')){
  if(!existsSync(chatFile(home)))throw Error('No offline model')
  const turn=(role,text)=>'<|im_start|>'+role+'\n'+text.replaceAll('<|','').replaceAll('|>','')+'<|im_end|>\n'
  const prompt=turn('system',instructions(lang)) + messages.map(m=>turn(m.role,m.content)).join('')+'<|im_start|>assistant\n<think>\n\n</think>\n\n'
  const file=join(home,'prompt-'+randomUUID()+'.tmp')
  try{
    writeFileSync(file,prompt,{mode:0o600})
    const result=await run(exe,['-m',chatFile(home),'-f',file,'-no-cnv','--no-display-prompt','--no-escape','--simple-io','-c','4096','-n','240','-t','4','--temp','0.55'],null,signal,120000)
    return result.replace(/<think>[\s\S]*?<\/think>|\[end of text\]/gi,'').trim()
  } finally {rmSync(file,{force:true})}
}
export async function onlineChat(key,messages,lang,signal,request=fetch){
  const response=await request('https://api.openai.com/v1/responses',{
    method:'POST',signal,redirect:'error',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({model:'gpt-5-mini',input:messages,store:false,instructions:instructions(lang),max_output_tokens:800,reasoning:{effort:'minimal'}})
  })
  if(!response.ok)throw Error('Online request failed ('+response.status+')')
  const body=await response.json()
  const text=body.output?.flatMap(item=>item.content||[]).filter(p=>p.type==='output_text').map(p=>p.text).join(' ').trim()
  if(!text)throw Error('No response')
  return text
}
