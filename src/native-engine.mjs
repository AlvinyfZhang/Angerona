import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs/promises'
import ort from 'onnxruntime-node'
import {NER_SPECS,parseVocab,runBatchedNER} from './ner-core.mjs'

const assetsDir=process.env.ANGERONA_ASSETS||path.join(__dirname,'assets')
const threads=Math.max(2,Math.min(8,os.cpus().length-1))
const sessions=new Map(),vocabs=new Map()
let ocrChars=null

async function loadSession(file){
 if(!sessions.has(file)){
  const bytes=await fs.readFile(path.join(assetsDir,file))
  const opt={executionProviders:['cpu'],intraOpNumThreads:threads,interOpNumThreads:1,graphOptimizationLevel:'all',enableCpuMemArena:true,enableMemPattern:true}
  if(file.endsWith('.ort'))opt.extra={session:{load_model_format:'ORT'}}
  sessions.set(file,await ort.InferenceSession.create(bytes,opt))
 }
 return sessions.get(file)
}
async function loadVocab(spec){
 if(!vocabs.has(spec.vocab)){
  const txt=await fs.readFile(path.join(assetsDir,spec.vocab),'utf8')
  vocabs.set(spec.vocab,parseVocab(txt,spec.vocab.endsWith('.json')))
 }
 return vocabs.get(spec.vocab)
}
async function runSpec(spec,blocks){
 const [sess,lex]=await Promise.all([loadSession(spec.file),loadVocab(spec)])
 const hasTypes=sess.inputNames.includes('token_type_ids')
 return runBatchedNER(blocks,lex,spec,async(ids,mask,types,bs,seqLen)=>{
  const feeds={input_ids:new ort.Tensor('int64',ids,[bs,seqLen]),attention_mask:new ort.Tensor('int64',mask,[bs,seqLen])}
  if(hasTypes)feeds.token_type_ids=new ort.Tensor('int64',types,[bs,seqLen])
  const res=await sess.run(feeds)
  return res[sess.outputNames[0]].data
 },16)
}
function mergeZhCompany(zhRows,coRows){
 return zhRows.map((zh,i)=>{
  const co=coRows[i]||[]
  const out=[...zh]
  for(const c of co){
   if(c.b-c.a<2)continue
   if(zh.some(z=>(z.k==='person'||z.k==='address')&&z.a<c.b&&z.b>c.a))continue
   out.push(c)
  }
  return out
 })
}
async function runDet({rgba,w,h}){
 const sess=await loadSession('det.ort'),n=w*h
 const x=new Float32Array(n*3)
 const mean=[.485,.456,.406],std=[.229,.224,.225]
 for(let i=0;i<n;i++){
  const p=i*4
  x[i]=(rgba[p+2]/255-mean[0])/std[0]
  x[n+i]=(rgba[p+1]/255-mean[1])/std[1]
  x[2*n+i]=(rgba[p]/255-mean[2])/std[2]
 }
 const out=await sess.run({x:new ort.Tensor('float32',x,[1,3,h,w])})
 return new Float32Array(out[sess.outputNames[0]].data)
}
async function runRecBatch({items}){
 if(!items.length)return []
 const sess=await loadSession('rec.onnx')
 if(!ocrChars)ocrChars=['',...(await fs.readFile(path.join(assetsDir,'ocr.txt'),'utf8')).split(/\r?\n/).filter(c=>c.length)]
 const indexed=items.map((it,idx)=>({...it,idx})).sort((a,b)=>a.w-b.w)
 const results=new Array(items.length)
 const maxBatch=16
 for(let start=0;start<indexed.length;start+=maxBatch){
  const batch=indexed.slice(start,start+maxBatch),bs=batch.length
  const maxW=Math.max(160,Math.ceil(batch[bs-1].w/8)*8),h=48,plane=maxW*h
  const x=new Float32Array(bs*3*plane)
  for(let b=0;b<bs;b++){
   const {rgba,w}=batch[b],base=b*3*plane
   for(let row=0;row<h;row++){
    const dstRow=row*maxW,srcRow=row*w
    for(let col=0;col<w;col++){
     const p=(srcRow+col)*4,di=dstRow+col
     x[base+di]=(rgba[p+2]/255-.5)*2
     x[base+plane+di]=(rgba[p+1]/255-.5)*2
     x[base+2*plane+di]=(rgba[p]/255-.5)*2
    }
   }
  }
  const out=(await sess.run({x:new ort.Tensor('float32',x,[bs,3,h,maxW])}))[sess.outputNames[0]]
  const [,steps,d]=out.dims,v=out.data
  for(let b=0;b<bs;b++){
   const off=b*steps*d
   let last=-1,text='',sum=0,count=0
   for(let t=0;t<steps;t++){
    let id=0,best=v[off+t*d]
    for(let j=1;j<d;j++){const val=v[off+t*d+j];if(val>best){best=val;id=j}}
    if(id!==last&&id&&ocrChars[id]){text+=ocrChars[id];sum+=best;count++}
    last=id
   }
   results[batch[b].idx]={text:text.trim(),confidence:count?sum/count:0}
  }
 }
 return results
}
async function handle(type,arg){
 if(type==='ner'){
  const [zh,co]=await Promise.all([runSpec(NER_SPECS.zh,arg),runSpec(NER_SPECS.company,arg)])
  return mergeZhCompany(zh,co)
 }
 if(type==='international')return runSpec(NER_SPECS.multi,arg)
 if(type==='det')return runDet(arg)
 if(type==='rec-batch')return runRecBatch(arg)
 throw Error('Unknown engine op: '+type)
}
if(process.parentPort){
 process.parentPort.on('message',async({data:{id,type,arg}})=>{
  try{process.parentPort.postMessage({id,value:await handle(type,arg)})}
  catch(e){process.parentPort.postMessage({id,error:e.message||'native engine error'})}
 })
 process.parentPort.postMessage({ready:true,threads})
}
export {handle}
