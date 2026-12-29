const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('angerona',{
 language:ipcRenderer.sendSync('language:get'),
 setLanguage:code=>ipcRenderer.invoke('language:set',code),
 save:(name,data)=>ipcRenderer.invoke('save-copy',name,data)
})
