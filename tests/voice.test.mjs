import test from 'node:test'
import assert from 'node:assert/strict'
import {interpret,stripWake,yes,no} from '../dist/commands.mjs'
import {answer} from '../dist/brain.mjs'
import {sample,today,shift} from '../dist/model.mjs'
import {onlineChat,transcribe} from '../desktop/engines.mjs'
test('English, Hindi and Hinglish commands resolve to the same reminder time',()=>{
  for(const phrase of [
    'Hey Nova, remind me to call Rahul tomorrow at five PM.',
    "Hey Nova, tomorrow evening at 5 o'clock, call Rahul.",
    'हे नोवा, कल शाम पाज बजे, राहुल कोप फों करने की याद दिलाना।',
    'हे नोवा, कल शाम पाँच बजे राहुल को फोन करने की याद दिलाना।',
    'Kal shaam paanch baje Rahul ko call karna yaad dilana']){
    const {query}=interpret(phrase)
    const {task}=answer(query,sample())
    assert.equal(task.time,'17:00',query)
    assert.equal(task.date,shift(today(),1))
    assert.match(task.title,/rahul|राहुल/i)
  }
})
test('controlled PC vocabulary and wake phrase',()=>{
  assert.equal(stripWake('Hey, Nova, open calculator.'),'open calculator')
  for(const prompt of ['Open calculator','Calculator kholo','कैलकुलेटर खोलो'])assert.equal(interpret(prompt).id,'calculator')
  for(const prompt of ['open cmd','open PowerShell','launch sample.exe','open calculator && shutdown','delete all files'])assert.notEqual(interpret(prompt).type,'pc')
  assert.equal(interpret('volume up').id,'louder')
  assert.equal(interpret('create folder Receipts').value,'Receipts')
  assert.equal(interpret('फाइल खोजो').type,undefined)
  assert.ok(yes('हाँ।')&&yes('haan')&&no('cancel')&&no('नहीं'))
})
test('local navigation, memories, notes and focus',()=>{
  assert.equal(interpret('मेरे आज के काम बताओ').query,'show my tasks today')
  assert.equal(interpret('note likho bring tea').query,'note bring tea')
  assert.equal(interpret('याद रखो कि मैं नौ बजे काम करता हूँ').query,'remember that मैं नौ बजे काम करता हूँ')
  assert.equal(interpret('start a 15 minute timer').minutes,15)
  assert.equal(interpret('settings kholo').id,'settings')
  assert.equal(interpret('सुनना बंद करो').type,'off')
})
test('online request sends only explicit text and skips storage, using a mock endpoint',async()=>{
 const input=[{role:'user',content:'What is a comet?'}]
 const text=await onlineChat('test-only',input,'hi',undefined,async(url,options)=>{
  assert.equal(url,'https://api.openai.com/v1/responses')
  const body=JSON.parse(options.body)
  assert.deepEqual(body.input,input);assert.equal(body.store,false)
  assert.match(body.instructions,/Hindi/)
  return {ok:true,json:async()=>({output:[{type:'message',content:[{type:'output_text',text:'धूमकेतु'}]}]})}
 })
 assert.equal(text,'धूमकेतु')
 await assert.rejects(onlineChat('test',input,'hi',undefined,async()=>({ok:false,status:401})),/401/)
})
test('speech rejects oversized and empty data before launching a process',async()=>{
 await assert.rejects(transcribe(new Int16Array(0),'en'),/Invalid/)
 await assert.rejects(transcribe(new Int16Array(480001),'hi'),/Invalid/)
})
