import * as ort from 'onnxruntime-web/wasm'
import {NER_SPECS,parseVocab,runBatchedNER} from './ner-core.mjs'
import {cropLines,detBoxes,mapRotated,quality,surface,unclear,visualItems} from './ocr-post.mjs'

const root=new URL('./assets/',self.location.href).href
ort.env.wasm.numThreads=self.crossOriginIsolated?Math.max(1,Math.min(6,(navigator.hardwareConcurrency||4)-1)):1
ort.env.wasm.wasmPaths=root
ort.env.logLevel='error'
const sessions=new Map(),vocabs=new Map()
let ocrChars=null

async function asset(file,asText=false){
 const res=await fetch(root+file)
 if(!res.ok)throw Error('缺少离线资源')
 return asText?res.text():new Uint8Array(await res.arrayBuffer())
}
async function load(file){
 if(!sessions.has(file)){
  const opt={executionProviders:['wasm'],graphOptimizationLevel:'all',enableCpuMemArena:true}
  if(file.endsWith('.ort'))opt.extra={session:{load_model_format:'ORT'}}
  sessions.set(file,await ort.InferenceSession.create(await asset(file),opt))
 }
 return sessions.get(file)
}
async function loadVocab(spec){
 if(!vocabs.has(spec.vocab))vocabs.set(spec.vocab,parseVocab(await asset(spec.vocab,true),spec.vocab.endsWith('.json')))
 return vocabs.get(spec.vocab)
}
async function runSpec(spec,blocks){
 const [sess,lex]=await Promise.all([load(spec.file),loadVocab(spec)])
 const hasTypes=sess.inputNames.includes('token_type_ids')
 return runBatchedNER(blocks,lex,spec,async(ids,mask,types,bs,seqLen)=>{
  const feeds={input_ids:new ort.Tensor('int64',ids,[bs,seqLen]),attention_mask:new ort.Tensor('int64',mask,[bs,seqLen])}
  if(hasTypes)feeds.token_type_ids=new ort.Tensor('int64',types,[bs,seqLen])
  return (await sess.run(feeds))[sess.outputNames[0]].data
 },8)
}
async function runDetWasm(rgba,w,h){
 const det=await load('det.ort'),n=w*h,x=new Float32Array(n*3)
 const mean=[.485,.456,.406],std=[.229,.224,.225]
 for(let i=0;i<n;i++){
  const p=i*4
  x[i]=(rgba[p+2]/255-mean[0])/std[0];x[n+i]=(rgba[p+1]/255-mean[1])/std[1];x[2*n+i]=(rgba[p]/255-mean[2])/std[2]
 }
 return (await det.run({x:new ort.Tensor('float32',x,[1,3,h,w])}))[det.outputNames[0]].data
}
async function runRecBatchWasm(items){
 if(!items.length)return []
 const rec=await load('rec.onnx')
 if(!ocrChars)ocrChars=['',...(await asset('ocr.txt',true)).split(/\r?\n/).filter(c=>c.length)]
 const indexed=items.map((it,idx)=>({...it,idx})).sort((a,b)=>a.w-b.w)
 const results=new Array(items.length)
 for(let start=0;start<indexed.length;start+=8){
  const batch=indexed.slice(start,start+8),bs=batch.length
  const maxW=Math.max(160,Math.ceil(batch[bs-1].w/8)*8),h=48,plane=maxW*h
  const x=new Float32Array(bs*3*plane)
  for(let b=0;b<bs;b++){
   const {rgba,w}=batch[b],base=b*3*plane
   for(let r=0;r<h;r++)for(let c=0;c<w;c++){
    const p=(r*w+c)*4,di=r*maxW+c
    x[base+di]=(rgba[p+2]/255-.5)*2;x[base+plane+di]=(rgba[p+1]/255-.5)*2;x[base+2*plane+di]=(rgba[p]/255-.5)*2
   }
  }
  const out=(await rec.run({x:new ort.Tensor('float32',x,[bs,3,h,maxW])}))[rec.outputNames[0]]
  const [,steps,d]=out.dims,v=out.data
  for(let b=0;b<bs;b++){
   const off=b*steps*d;let last=-1,text='',sum=0,count=0
   for(let t=0;t<steps;t++){
    let id=0,best=v[off+t*d]
    for(let j=1;j<d;j++)if(v[off+t*d+j]>best){best=v[off+t*d+j];id=j}
    if(id!==last&&id&&ocrChars[id]){text+=ocrChars[id];sum+=best;count++}
    last=id
   }
   results[batch[b].idx]={text:text.trim(),confidence:count?sum/count:0}
  }
 }
 return results
}
async function ocrWasm(image,rotate=true){
 const scale=Math.min(2,1344/Math.max(image.width,image.height))
 const w=Math.max(32,Math.round(image.width*scale/32)*32),h=Math.max(32,Math.round(image.height*scale/32)*32)
 const ctx=surface(w,h);ctx.drawImage(image,0,0,w,h)
 const boxes=detBoxes(await runDetWasm(ctx.getImageData(0,0,w,h).data,w,h),w,h,image.width,image.height)
 if(rotate&&boxes.length&&boxes.filter(b=>b.height>2*b.width).length>=boxes.length*.48){
  const runTurn=async turn=>{
   const vert=turn!==2,rctx=surface(vert?image.height:image.width,vert?image.width:image.height)
   rctx.translate(rctx.canvas.width/2,rctx.canvas.height/2);rctx.rotate(Math.PI*turn/2);rctx.drawImage(image,-image.width/2,-image.height/2)
   return mapRotated(await ocrWasm(rctx.canvas,false),image.width,image.height,turn)
  }
  const left=await runTurn(-1);if(!unclear(left))return left
  const right=await runTurn(1);return quality(left)>quality(right)?left:right
 }
 boxes.sort((a,b)=>a.cy-b.cy)
 if(boxes.length>1200)throw Error('页面文字区域过多，请分割图片后再试')
 const recs=await runRecBatchWasm(cropLines(image,boxes))
 const results=[]
 for(let i=0;i<boxes.length;i++){
  const {cx,cy,width,height,angle}=boxes[i],{text,confidence}=recs[i]
  const bw=width*Math.cos(angle)+height*Math.abs(Math.sin(angle)),bh=height*Math.cos(angle)+width*Math.abs(Math.sin(angle))
  if(text&&confidence>.24)results.push({text,x:cx-bw/2,y:cy-bh/2,w:bw,h:bh,confidence})
 }
 if(rotate&&boxes.length&&unclear(results)){
  const rctx=surface(image.width,image.height)
  rctx.translate(image.width/2,image.height/2);rctx.rotate(Math.PI);rctx.drawImage(image,-image.width/2,-image.height/2)
  const up=mapRotated(await ocrWasm(rctx.canvas,false),image.width,image.height,2)
  if(quality(up)>quality(results))return up
 }
 return results
}
self.onmessage=async({data:{type,arg,id}})=>{
 try{
  if(type==='visual')self.postMessage({id,value:visualItems(arg.bitmap)})
  else if(type==='ner'){
   const [zh,co]=await Promise.all([runSpec(NER_SPECS.zh,arg),runSpec(NER_SPECS.company,arg)])
   self.postMessage({id,value:zh.map((r,i)=>[...r,...(co[i]||[]).filter(c=>c.b-c.a>=2&&!r.some(z=>(z.k==='person'||z.k==='address')&&z.a<c.b&&z.b>c.a))])})
  }else if(type==='international')self.postMessage({id,value:await runSpec(NER_SPECS.multi,arg)})
  else{
   const visual=visualItems(arg.bitmap);let words=[],failed=false
   if(arg.scan){try{words=await ocrWasm(arg.bitmap)}catch(e){failed=true;console.error('OCR engine',e.message)}}
   self.postMessage({id,value:{words,visual,failed}})
  }
 }catch(e){console.error('engine',e.message);self.postMessage({id,error:true})}
 finally{arg?.bitmap?.close?.()}
}
