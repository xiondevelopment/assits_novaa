// Run in Electron against a dedicated test directory, never the user's profile.
import {interpret} from '../dist/commands.mjs'
import {answer} from '../dist/brain.mjs'
import {sample,shift,today} from '../dist/model.mjs'
import {app,dialog,BrowserWindow} from 'electron'
import {join} from 'node:path'
import {mkdirSync,writeFileSync,appendFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
const base=process.env.NOVA_TEST_DIR
if (!base || !base.includes('nova-smoke-')) throw Error('Set NOVA_TEST_DIR to a new nova-smoke- directory')
mkdirSync(base,{recursive:true})
process.env.LOCALAPPDATA=base
app.setPath('userData',base)
const record=value=>appendFileSync(join(base,'test.log'),value+'\n')
record('Started')
const fail=err=>{record(err.stack||String(err));console.error(err);app.exit(1)}
dialog.showErrorBox=(title,detail)=>fail(Error(title+' '+detail))
const watchdog=setTimeout(()=>fail(Error('Startup timed out')),180000)
app.on('web-contents-created',(_e,w)=>{
  w.once('did-finish-load',async()=>{
    try {
      const js=code=>w.executeJavaScript(code)
      for (let i=0;i<100&&!await js("!!document.querySelector('.db-side')");i++) await wait(100)
      assert.equal(await js('typeof require'),'undefined')
      const reopen=process.env.NOVA_REOPEN==='1'
      if (!reopen) {
        await js(`document.querySelector('.newtask').click()
          document.querySelector('#taskform [name=title]').value='Desktop persistence check'
          document.querySelector('#taskform').requestSubmit()`)
      }
      await js("document.querySelector('.db-side').click()")
      assert.equal(await js("document.querySelector('.db-badge').textContent"),'Connected')
      assert.equal(await js('localStorage.length'),0)
      assert.equal(await js("window.novaDesktop.load().then(x=>x.state.tasks.filter(t=>t.title==='Desktop persistence check').length)"),1)
      assert.equal(await js("!!document.querySelector('#voice-settings')"),true)
      if(!reopen&&process.env.NOVA_CHECK_SPEECH==='1'){
        for(const [lang,text] of [['en','Hey Nova, open calculator.'],['hi','हे नोवा, कल शाम पाँच बजे राहुल को फोन करने की याद दिलाना।']]){
          record('Testing '+lang)
          const result=await js(`(async()=>{
            const api=window.novaDesktop
            await api.voice('configure',{language:'${lang}'})
            const {samples,sampleRate}=await api.voice('speak',{lang:'${lang}',text:'${text}'})
            const pcm=new Int16Array(12000+Math.ceil(samples.length*16000/sampleRate))
            for(let i=0;i<pcm.length-12000;i++)pcm[4000+i]=Math.round(samples[Math.floor(i*sampleRate/16000)]*30000)
            if('${lang}'==='en'){
              await api.voice('configure',{wake:true})
              const detected=await api.voice('hear',{idle:true,pcm})
              await api.voice('configure',{wake:false})
              if(!detected)throw Error('Wake detection failed')
            }
            return (await api.voice('hear',{idle:false,pcm})).text
          })()`)
          record('Result '+result)
          const intent=interpret(result)
          if(lang==='en')assert.equal(intent.id,'calculator')
          else {
            assert.match(result,/[\u0900-\u097f]/)
            const task=answer(intent.query,sample()).task
            assert.equal(task?.time,'17:00')
            assert.equal(task?.date,shift(today(),1))
          }
        }
        await js("window.novaDesktop.voice('configure',{language:'auto'})")
      }
      if (process.platform==='win32') {
        const window=BrowserWindow.fromWebContents(w)
        window.close()
        assert.equal(window.isVisible(),false)
      }
      writeFileSync(join(base,reopen?'reopened.ok':'created.ok'),'ok')
      clearTimeout(watchdog)
      console.log('Desktop smoke test passed')
      app.quit()
    } catch(error) {fail(error)}
  })
})
await import('./main.mjs')
