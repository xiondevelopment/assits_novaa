const {contextBridge, ipcRenderer} = require('electron')
contextBridge.exposeInMainWorld('novaDesktop', {
  voice:(op,data)=>ipcRenderer.invoke('nova:voice',op,data),
  onVoice:cb=>ipcRenderer.on('nova:signal',(_event,op,value)=>cb(op,value)),
  load:()=>ipcRenderer.invoke('nova:load'),
  save:(state,restore=false)=>ipcRenderer.sendSync('nova:save',state,restore),
  files:action=>ipcRenderer.invoke('nova:files',action),
  notify:text=>ipcRenderer.send('nova:notify',text)
})
