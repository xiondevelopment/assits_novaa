// Run in Electron against a dedicated test directory, never the user's profile.
import {app,dialog,BrowserWindow} from 'electron'
import {join} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
const base=process.env.NOVA_TEST_DIR
if (!base || !base.includes('nova-smoke-')) throw Error('Set NOVA_TEST_DIR to a new nova-smoke- directory')
mkdirSync(base,{recursive:true})
process.env.LOCALAPPDATA=base
app.setPath('userData',base)
const fail=err=>{console.error(err);app.exit(1)}
dialog.showErrorBox=(title,detail)=>fail(Error(title+' '+detail))
const watchdog=setTimeout(()=>fail(Error('Startup timed out')),30000)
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
