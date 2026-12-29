import * as ort from 'onnxruntime-web/wasm'
import jsQR from 'jsqr'
import {roundSeals} from './stamps.mjs'
const root = new URL('./assets/', self.location.href).href
ort.env.wasm.numThreads = 1
ort.env.wasm.wasmPaths = root
ort.env.logLevel = 'error'
const sessions = new Map()
async function asset(file,asText=false){
 const res=await fetch(root+file)
 if(!res.ok)throw Error('缺少离线资源')
 return asText?res.text():new Uint8Array(await res.arrayBuffer())
}
async function load(file){
 if(!sessions.has(file)){
   let opt={executionProviders:['wasm'],graphOptimizationLevel:'all',enableCpuMemArena:false}
   if(file.endsWith('.ort'))opt.extra={session:{load_model_format:'ORT'}}
   sessions.set(file,await ort.InferenceSession.create(await asset(file),opt))
 }
 return sessions.get(file)
}
let vocab,chars,worldVocab
async function entities(blocks,multi=false){
 if(!vocab)vocab=new Map((await asset('vocab.txt',true)).split(/\r?\n/).map((s,i)=>[s,i]))
 if(multi&&!worldVocab)worldVocab=new Map((await asset('multilingual.txt',true)).split(/\r?\n/).map((s,i)=>[s,i]))
 const lex=multi?worldVocab:vocab
 const session=await load(multi?'multilingual.onnx':'ner.onnx'), output=blocks.map(()=>[])
 let tokens=[]
 for(let block=0;block<blocks.length;block++){
  const line=blocks[block]
  if(!multi&&!/[\u3400-\u9fff]/.test(line))continue
  const splitter=multi?/\p{Script=Han}|(?:(?!\p{Script=Han})[\p{L}\p{M}\p{N}])+|[^\s]/gu:/[a-zA-Z0-9]+|[^\s]/gu
  for(const m of line.matchAll(splitter)){
   const str=multi?m[0]:m[0].toLowerCase()
   let i=0
   while(i<str.length){
    let j=Math.min(i+16,str.length),id
    for(;j>i;j--)if((id=lex.get((i?'##':'')+str.slice(i,j)))!==undefined)break
    if(j<=i){j=str.length;id=100}
    tokens.push({block,a:m.index+i,b:m.index+j,id,start:m.index,end:m.index+m[0].length})
    i=j
   }
  }
  tokens.push({block:-1,id:102})
 }
 for(let offset=0;offset<tokens.length;){
  let end=Math.min(offset+254,tokens.length)
  if(end<tokens.length)for(let j=end-1;j>offset+200;j--)if(tokens[j].block===-1){end=j+1;break}
  const part=tokens.slice(offset,end), ids=[101,...part.map(t=>t.id),102]
  const input=arr=>new ort.Tensor('int64',BigInt64Array.from(arr,BigInt),[1,arr.length])
  const logits=(await session.run({input_ids:input(ids),token_type_ids:input(ids.map(()=>0)),attention_mask:input(ids.map(()=>1))})).logits.data
  let current
  for(let i=0;i<part.length;i++){
   const t=part[i],at=(i+1)*9
   let label=0
   for(let k=1;k<9;k++)if(logits[at+k]>logits[at+label])label=k
   let type=(multi?['','date','date','person','person','org','org','address','address']:['','person','person','org','org','address','address'])[label]
   if(multi&&type){
     let total=0
     for(let j=0;j<9;j++)total+=Math.exp(logits[at+j]-logits[at+label])
     if(1/total<.68)type=null
   }
   if(t.block<0||!type){current=null;continue}
   if(label%2===1||!current||current.k!==type){
    current={k:type,a:multi?t.start:t.a,b:multi?t.end:t.b,multi};output[t.block].push(current)
   }else current.b=multi?t.end:t.b
  }
  offset=end===tokens.length?end:end-(part.at(-1)?.block===-1?0:24)
 }
 return output
}
function surface(w,h){
 const canvas=new OffscreenCanvas(w,h)
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 ctx.fillStyle='white';ctx.fillRect(0,0,w,h)
 return ctx
}
function tensor(ctx,detect=false){
 const {width:w,height:h}=ctx.canvas, n=w*h
 const px=ctx.getImageData(0,0,w,h).data
 const x=new Float32Array(n*3)
 const mean=detect?[.485,.456,.406]:[.5,.5,.5],std=detect?[.229,.224,.225]:[.5,.5,.5]
 for(let c=0;c<3;c++)for(let i=0;i<n;i++)x[c*n+i]=(px[4*i+2-c]/255-mean[c])/std[c]
 return new ort.Tensor('float32',x,[1,3,h,w])
}
function components(map,w,h,cb){
 const queue=new Int32Array(w*h)
 for(let p=0;p<map.length;p++)if(map[p]){
   let tail=1,head=0,x0=w,y0=h,x1=0,y1=0,sx=0,sy=0,xx=0,xy=0
   queue[0]=p;map[p]=0
   while(head<tail){
     const i=queue[head++], x=i%w,y=(i/w)|0
     x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)
     sx+=x;sy+=y;xx+=x*x;xy+=x*y
     for(let row=Math.max(0,y-1);row<=Math.min(h-1,y+1);row++){
       for(let col=Math.max(0,x-1);col<=Math.min(w-1,x+1);col++){
         const j=row*w+col
         if(map[j]){map[j]=0;queue[tail++]=j}
       }
     }
   }
   cb({x0,x1,y0,y1,cx:sx/tail,cy:sy/tail,slope:(xy-sx*sy/tail)/(xx-sx*sx/tail||1)},queue.subarray(0,tail))
 }
}
function visualItems(image){
 const scale=Math.min(1,1100/Math.max(image.width,image.height)), w=Math.round(image.width*scale),h=Math.round(image.height*scale)
 const ctx=surface(w,h);ctx.drawImage(image,0,0,w,h)
 const pixels=ctx.getImageData(0,0,w,h).data,red=new Uint8Array(w*h)
 let visual=[]
 for(let i=0;i<red.length;i++){
   const r=pixels[4*i],g=pixels[4*i+1],b=pixels[4*i+2]
   if(r>96&&r-g>26&&r-b>19&&r>g*1.15)red[i]=1
 }
 const block=Math.max(3,Math.round(Math.max(w,h)/180)),ww=Math.ceil(w/block),hh=Math.ceil(h/block)
 const grid=new Uint8Array(ww*hh)
 for(let i=0;i<red.length;i++)if(red[i])grid[Math.floor(i/w/block)*ww+Math.floor(i%w/block)]=1
 components(grid,ww,hh,({x0,x1,y0,y1},points)=>{
  let dx=(x1-x0+1)*block,dy=(y1-y0+1)*block
  if(points.length<12||dx/dy>3.2||dy/dx>3.2||dx*dy>w*h*.7)return
  const pad=Math.max(block,Math.round(Math.max(dx,dy)*.11))
  visual.push({k:'stamp',x:(x0*block-pad)/scale,y:(y0*block-pad)/scale,w:(dx+2*pad)/scale,h:(dy+2*pad)/scale})
 })
 for(const box of roundSeals(pixels,w,h)){
   for(const key of ['x','y','w','h'])box[key]/=scale
   let other=visual.find(b=>Math.hypot(b.x+b.w/2-box.x-box.w/2,b.y+b.h/2-box.y-box.h/2)<Math.max(b.w,box.w)*.35)
   if(other){
    const right=Math.max(other.x+other.w,box.x+box.w),bottom=Math.max(other.y+other.h,box.y+box.h)
    other.x=Math.min(other.x,box.x);other.y=Math.min(other.y,box.y)
    other.w=right-other.x;other.h=bottom-other.y
   }else visual.push(box)
 }
 visual=visual.filter((b,i)=>!visual.some((other,j)=>
  j!==i&&other.w*other.h>b.w*b.h&&b.x>=other.x-2&&b.y>=other.y-2&&
  b.x+b.w<=other.x+other.w+2&&b.y+b.h<=other.y+other.h+2))
 if(Math.min(w,h)>70){
  for(let i=0;i<4;i++){
   const qr=jsQR(pixels,w,h,{inversionAttempts:'dontInvert'})
   if(!qr)break
   const pts=Object.entries(qr.location).filter(([k])=>k.endsWith('Corner')).map(([,p])=>p)
   const x=Math.max(0,Math.floor(Math.min(...pts.map(p=>p.x))-6)),y=Math.max(0,Math.floor(Math.min(...pts.map(p=>p.y))-6))
   const right=Math.min(w,Math.ceil(Math.max(...pts.map(p=>p.x))+6)),bottom=Math.min(h,Math.ceil(Math.max(...pts.map(p=>p.y))+6))
   visual.push({k:'qr',x:x/scale,y:y/scale,w:(right-x)/scale,h:(bottom-y)/scale})
   for(let j=y;j<bottom;j++)pixels.fill(255,(j*w+x)*4,(j*w+right)*4)
  }
 }
 return visual
}
async function rotatedOCR(image,turn){
 const vertical=turn!==2
 const ctx=surface(vertical?image.height:image.width,vertical?image.width:image.height)
 ctx.translate(ctx.canvas.width/2,ctx.canvas.height/2)
 ctx.rotate(Math.PI*turn/2);ctx.drawImage(image,-image.width/2,-image.height/2)
 const words=await ocr(ctx.canvas,false)
 return words.map(b=>{
  if(turn===2)return {...b,x:image.width-b.x-b.w,y:image.height-b.y-b.h,whole:true}
  const x=turn===1?b.y:image.width-b.y-b.h
  const y=turn===1?image.height-b.x-b.w:b.x
  return {...b,x,y,w:b.h,h:b.w,whole:true}
 })
}
function quality(words){return words.reduce((s,w)=>s+w.confidence**3*Math.min(26,w.text.length),0)}
function unclear(words){return !words.length||words.reduce((n,w)=>n+w.confidence,0)/words.length<.71}
async function ocr(image,rotate=true){
 const det=await load('det.ort'),rec=await load('rec.onnx')
 if(!chars)chars=['',...(await asset('ocr.txt',true)).split(/\r?\n/).filter(c=>c.length)]
 const scale=Math.min(2,1344/Math.max(image.width,image.height))
 const w=Math.max(32,Math.round(image.width*scale/32)*32),h=Math.max(32,Math.round(image.height*scale/32)*32)
 const ctx=surface(w,h)
 ctx.drawImage(image,0,0,w,h)
 const values=(await det.run({x:tensor(ctx,true)}))[det.outputNames[0]].data
 const mask=new Uint8Array(w*h)
 for(let i=0;i<mask.length;i++)mask[i]=values[i]>.265?1:0
 const boxes=[]
 components(mask,w,h,({x0,x1,y0,y1,cx,cy,slope},points)=>{
   if(points.length<10||x1-x0<3||y1-y0<2)return
   if(x1-x0<(y1-y0)*1.35||Math.abs(slope)>.75)slope=0
   let score=0,top=Infinity,bottom=-Infinity
   for(const i of points){score+=values[i];const v=Math.floor(i/w)-slope*(i%w-cx);top=Math.min(top,v);bottom=Math.max(bottom,v)}
   if(score/points.length<.455)return
   let width=x1-x0+1,height=bottom-top+1
   let pad=Math.min(width,height)*.63
   let sx=image.width/w,sy=image.height/h
   boxes.push({cx:(x0+x1+1)/2*sx,cy:(top+bottom+1)/2*sy,width:(width+pad*2)*sx,height:(height+pad*2)*sy,angle:Math.atan(slope*sy/sx)})
 })
 if(rotate&&boxes.length&&boxes.filter(b=>b.height>2*b.width).length>=boxes.length*.48){
   const left=await rotatedOCR(image,-1)
   if(!unclear(left))return left
   const right=await rotatedOCR(image,1)
   return quality(left)>quality(right)?left:right
 }
 boxes.sort((a,b)=>a.cy-b.cy)
 if(boxes.length>450)throw Error('页面文字区域过多，请分割图片后再试')
 const results=[]
 for(const box of boxes){
  const {cx,cy,width,height,angle}=box
  let cw=Math.max(12,Math.min(2048,Math.round(48*width/height)))
  const padded=Math.max(160,Math.ceil(cw/8)*8)
  const line=surface(padded,48)
  line.fillStyle='rgb(127,127,127)';line.fillRect(0,0,padded,48)
  line.fillStyle='white';line.fillRect(0,0,cw,48)
  line.beginPath();line.rect(0,0,cw,48);line.clip()
  line.translate(cw/2,24);line.scale(cw/width,48/height);line.rotate(-angle);line.drawImage(image,-cx,-cy)
  const logits=(await rec.run({x:tensor(line)}))[rec.outputNames[0]]
  const [_,steps,d]=logits.dims,v=logits.data
  let last=-1,text='',sum=0,count=0
  for(let i=0;i<steps;i++){
    let id=0
    for(let j=1;j<d;j++)if(v[i*d+j]>v[i*d+id])id=j
    if(id!==last&&id&&chars[id]){text+=chars[id];sum+=v[i*d+id];count++}
    last=id
  }
  const bw=width*Math.cos(angle)+height*Math.abs(Math.sin(angle)),bh=height*Math.cos(angle)+width*Math.abs(Math.sin(angle))
  if(text.trim()&&sum/count>.24)results.push({text:text.trim(),x:cx-bw/2,y:cy-bh/2,w:bw,h:bh,confidence:sum/count})
 }
 if(rotate&&boxes.length&&unclear(results)){
  const upsideDown=await rotatedOCR(image,2)
  if(quality(upsideDown)>quality(results))return upsideDown
 }
 return results
}
self.onmessage=async ({data:{type,arg,id}})=>{
 try{
   if(type==='ner'||type==='international')self.postMessage({id,value:await entities(arg,type==='international')})
   else{
    const visual=visualItems(arg.bitmap)
    let words=[],failed=false
    if(arg.scan){
     try{words=await ocr(arg.bitmap)}catch(error){failed=true;console.error('OCR engine',error.message)}
    }
    self.postMessage({id,value:{words,visual,failed}})
   }
 }catch(error){console.error('engine',error.message);self.postMessage({id,error:true})}
 finally{arg.bitmap?.close()}
}
