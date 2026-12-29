const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('angerona',{
 language:ipcRenderer.sendSync('language:get'),
 setLanguage:code=>ipcRenderer.invoke('language:set',code),
 save:(name,data)=>ipcRenderer.invoke('save-copy',name,data),
 saveBegin:name=>ipcRenderer.invoke('save:begin',name),
 saveChunk:(token,chunk)=>ipcRenderer.invoke('save:chunk',token,chunk),
 saveEnd:(token,commit)=>ipcRenderer.invoke('save:end',token,commit),
 infer:(type,arg)=>ipcRenderer.invoke('engine:infer',type,arg)
})
