const {utilityProcess,dialog}=require('electron')
const path=require('node:path')
const fs=require('node:fs/promises')
const crypto=require('node:crypto')

let engine=null,engineReady=null,engineFailed=false,reqId=0
const pending=new Map()

function ensureEngine(baseDir){
 if(engineFailed)return Promise.reject(Error('NATIVE_UNAVAILABLE'))
 if(engineReady)return engineReady
 engineReady=new Promise((resolve,reject)=>{
  let settled=false
  const child=utilityProcess.fork(path.join(baseDir,'native-engine.cjs'),[],{
   env:{...process.env,ANGERONA_ASSETS:path.join(baseDir,'assets')},
   serviceName:'AngeronaInference'
  })
  engine=child
  const fail=msg=>{
   if(!settled){settled=true;engineFailed=true;engineReady=null;engine=null;reject(Error('NATIVE_UNAVAILABLE'))}
   else{
    engine=null;engineReady=null
    for(const {reject:rej} of pending.values())rej(Error(msg||'NATIVE_UNAVAILABLE'))
    pending.clear()
   }
  }
  child.on('message',msg=>{
   if(msg?.ready){if(!settled){settled=true;resolve(child)}return}
   const job=pending.get(msg?.id)
   if(!job)return
   pending.delete(msg.id)
   msg.error?job.reject(Error(msg.error)):job.resolve(msg.value)
  })
  child.on('exit',()=>fail('NATIVE_UNAVAILABLE'))
 })
 return engineReady
}
async function runNativeInfer(baseDir,type,arg){
 const child=await ensureEngine(baseDir)
 return new Promise((resolve,reject)=>{
  const id=++reqId
  pending.set(id,{resolve,reject})
  child.postMessage({id,type,arg})
 })
}
function stopNativeEngine(){
 if(engine){try{engine.kill()}catch{} engine=null;engineReady=null}
 for(const {reject} of pending.values())reject(Error('已取消'))
 pending.clear()
}
const streams=new Map()
const validName=/^(?:Redacted|脱敏|已遮蔽)[\d_-]*\.(docx|xlsx|pptx|txt|md|csv|tsv|log|pdf|png|zip)$/i
async function beginSave(win,name,testing,title){
 if(!validName.test(name))return {status:'error'}
 const ext=name.split('.').pop()
 try{
  const choice=testing?{filePath:path.resolve('.build/output',name)}:await dialog.showSaveDialog(win,{title,defaultPath:name,filters:[{name:ext.toUpperCase(),extensions:[ext]}]})
  if(choice.canceled||!choice.filePath)return {status:'cancel'}
  const target=choice.filePath.toLowerCase().endsWith('.'+ext)?choice.filePath:choice.filePath+'.'+ext
  const handle=await fs.open(target,'wx',0o600)
  const token=crypto.randomUUID()
  streams.set(token,{handle,target})
  return {status:'ok',token}
 }catch(e){return {status:e.code==='EEXIST'?'exists':'error'}}
}
async function writeSaveChunk(token,chunk){
 const entry=streams.get(token)
 if(!entry||!(chunk instanceof Uint8Array))return false
 try{await entry.handle.write(chunk);return true}catch{return false}
}
async function endSave(token,commit){
 const entry=streams.get(token)
 if(!entry)return 'error'
 streams.delete(token)
 try{await entry.handle.close()}catch{}
 if(!commit){try{await fs.unlink(entry.target)}catch{} return 'cancel'}
 return 'ok'
}
module.exports={runNativeInfer,stopNativeEngine,beginSave,writeSaveChunk,endSave,validName}
