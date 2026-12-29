import {stopOCR} from './multilingual.mjs'
let worker,n=0
const pending=new Map()
export function disposeWorker(){
 stopOCR()
 worker?.terminate();worker=null
 for(const {reject} of pending.values())reject(Error('已取消'))
 pending.clear()
}
export function run(type,arg){
 if(!worker){
  worker=new Worker('./inference.js',{type:'module'})
  worker.onmessage=({data})=>{
   const job=pending.get(data.id)
   if(!job)return
   pending.delete(data.id)
   data.error?job.reject(Error('本地识别未成功')):job.resolve(data.value)
  }
  worker.onerror=disposeWorker
 }
 return new Promise((resolve,reject)=>{
  const id=++n
  pending.set(id,{resolve,reject})
  worker.postMessage({type,arg,id},arg.bitmap?[arg.bitmap]:[])
 })
}
