import {stopOCR} from './multilingual.mjs'
import {cropLines,detBoxes,mapRotated,quality,surface,unclear} from './ocr-post.mjs'

let worker,n=0,epoch=0
const pending=new Map()

export function cancelWork(){
 epoch++
 stopOCR()
 for(const {reject} of pending.values())reject(Error('已取消'))
 pending.clear()
}
export function disposeWorker(){
 cancelWork()
 worker?.terminate();worker=null
}
function runWorker(type,arg){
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
  worker.postMessage({type,arg,id},arg?.bitmap?[arg.bitmap]:[])
 })
}
const hasNative=()=>typeof window!=='undefined'&&typeof window.angerona?.infer==='function'

async function nativeInfer(type,arg){
 const myEpoch=epoch
 const res=await window.angerona.infer(type,arg)
 if(myEpoch!==epoch)throw Error('已取消')
 return res
}
async function ocrNative(image,rotate=true){
 const scale=Math.min(2,1344/Math.max(image.width,image.height))
 const w=Math.max(32,Math.round(image.width*scale/32)*32),h=Math.max(32,Math.round(image.height*scale/32)*32)
 const ctx=surface(w,h);ctx.drawImage(image,0,0,w,h)
 const rgba=new Uint8Array(ctx.getImageData(0,0,w,h).data.buffer)
 const detData=await nativeInfer('det',{rgba,w,h})
 const boxes=detBoxes(detData,w,h,image.width,image.height)
 if(rotate&&boxes.length&&boxes.filter(b=>b.height>2*b.width).length>=boxes.length*.48){
  const runTurn=async turn=>{
   const vert=turn!==2,rctx=surface(vert?image.height:image.width,vert?image.width:image.height)
   rctx.translate(rctx.canvas.width/2,rctx.canvas.height/2);rctx.rotate(Math.PI*turn/2);rctx.drawImage(image,-image.width/2,-image.height/2)
   return mapRotated(await ocrNative(rctx.canvas,false),image.width,image.height,turn)
  }
  const left=await runTurn(-1);if(!unclear(left))return left
  const right=await runTurn(1);return quality(left)>quality(right)?left:right
 }
 boxes.sort((a,b)=>a.cy-b.cy)
 if(boxes.length>1200)throw Error('页面文字区域过多，请分割图片后再试')
 const recs=boxes.length?await nativeInfer('rec-batch',{items:cropLines(image,boxes)}):[]
 const results=[]
 for(let i=0;i<boxes.length;i++){
  const {cx,cy,width,height,angle}=boxes[i],{text,confidence}=recs[i]
  const bw=width*Math.cos(angle)+height*Math.abs(Math.sin(angle)),bh=height*Math.cos(angle)+width*Math.abs(Math.sin(angle))
  if(text&&confidence>.24)results.push({text,x:cx-bw/2,y:cy-bh/2,w:bw,h:bh,confidence})
 }
 if(rotate&&boxes.length&&unclear(results)){
  const rctx=surface(image.width,image.height)
  rctx.translate(image.width/2,image.height/2);rctx.rotate(Math.PI);rctx.drawImage(image,-image.width/2,-image.height/2)
  const up=mapRotated(await ocrNative(rctx.canvas,false),image.width,image.height,2)
  if(quality(up)>quality(results))return up
 }
 return results
}
export async function run(type,arg){
 if(hasNative()){
  try{
   if(type==='ner'||type==='international')return await nativeInfer(type,arg)
   if(type==='image'){
    const bmp=arg.bitmap
    try{
     const visBmp=await createImageBitmap(bmp)
     const visP=runWorker('visual',{bitmap:visBmp})
     let words=[],failed=false
     const ocrP=arg.scan?ocrNative(bmp).catch(e=>{if(e.message==='已取消')throw e;failed=true;return []}):Promise.resolve([])
     const [visual,w]=await Promise.all([visP,ocrP])
     words=w
     return {words,visual,failed}
    }finally{bmp?.close?.()}
   }
  }catch(e){
   if(e.message==='已取消')throw e
   if(e.message!=='NATIVE_UNAVAILABLE')throw e
  }
 }
 return runWorker(type,arg)
}
