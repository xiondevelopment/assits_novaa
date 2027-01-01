const {contextBridge, ipcRenderer} = require('electron')
contextBridge.exposeInMainWorld('novaDesktop', {
  load:()=>ipcRenderer.invoke('nova:load'),
  save:(state,restore=false)=>ipcRenderer.sendSync('nova:save',state,restore),
  files:action=>ipcRenderer.invoke('nova:files',action),
  notify:text=>ipcRenderer.send('nova:notify',text)
})
