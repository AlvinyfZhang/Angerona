import jsQR from 'jsqr'
import {isBlueSealPixel,isRedSealPixel,roundSeals} from './stamps.mjs'

export function surface(w,h){
 const canvas=new OffscreenCanvas(w,h)
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 ctx.fillStyle='white';ctx.fillRect(0,0,w,h)
 return ctx
}
export function components(map,w,h,cb){
 const queue=new Int32Array(w*h)
 for(let p=0;p<map.length;p++)if(map[p]){
  let tail=1,head=0,x0=w,y0=h,x1=0,y1=0,sx=0,sy=0,xx=0,xy=0
  queue[0]=p;map[p]=0
  while(head<tail){
   const i=queue[head++],x=i%w,y=(i/w)|0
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
function scanColorSeals(pixels,w,h,scale,pred,maxAspect,minPts){
 const out=[]
 const block=Math.max(3,Math.round(Math.max(w,h)/180)),ww=Math.ceil(w/block),hh=Math.ceil(h/block)
 const grid=new Uint8Array(ww*hh)
 for(let i=0;i<w*h;i++){
  const p=i*4
  if(pred(pixels[p],pixels[p+1],pixels[p+2]))grid[Math.floor(((i/w)|0)/block)*ww+Math.floor((i%w)/block)]=1
 }
 components(grid,ww,hh,({x0,x1,y0,y1},points)=>{
  const dx=(x1-x0+1)*block,dy=(y1-y0+1)*block
  if(points.length<minPts||dx/dy>maxAspect||dy/dx>maxAspect||dx*dy>w*h*.45)return
  if(y0*block<h*.18&&dx>w*.42&&dx/dy>2.4)return // Skip red-header title banners
  const pad=Math.max(block,Math.round(Math.max(dx,dy)*.11))
  out.push({k:'stamp',x:Math.max(0,(x0*block-pad)/scale),y:Math.max(0,(y0*block-pad)/scale),w:(dx+2*pad)/scale,h:(dy+2*pad)/scale})
 })
 return out
}
export function visualItems(image){
 const scale=Math.min(1,1100/Math.max(image.width,image.height)),w=Math.round(image.width*scale),h=Math.round(image.height*scale)
 const ctx=surface(w,h);ctx.drawImage(image,0,0,w,h)
 const pixels=ctx.getImageData(0,0,w,h).data
 let visual=[
  ...scanColorSeals(pixels,w,h,scale,isRedSealPixel,3.2,12),
  ...scanColorSeals(pixels,w,h,scale,isBlueSealPixel,2.2,18)
 ]
 for(const box of roundSeals(pixels,w,h)){
  for(const key of ['x','y','w','h'])box[key]/=scale
  const other=visual.find(b=>Math.hypot(b.x+b.w/2-box.x-box.w/2,b.y+b.h/2-box.y-box.h/2)<Math.max(b.w,box.w)*.35)
  if(other){
   const right=Math.max(other.x+other.w,box.x+box.w),bottom=Math.max(other.y+other.h,box.y+box.h)
   other.x=Math.min(other.x,box.x);other.y=Math.min(other.y,box.y)
   other.w=right-other.x;other.h=bottom-other.y
  }else visual.push(box)
 }
 visual=visual.filter((b,i)=>!visual.some((other,j)=>j!==i&&other.w*other.h>b.w*b.h&&b.x>=other.x-2&&b.y>=other.y-2&&b.x+b.w<=other.x+other.w+2&&b.y+b.h<=other.y+other.h+2))
 if(Math.min(w,h)>70){
  const copy=new Uint8ClampedArray(pixels)
  for(let i=0;i<6;i++){
   const qr=jsQR(copy,w,h,{inversionAttempts:'attemptBoth'})
   if(!qr)break
   const pts=Object.entries(qr.location).filter(([k])=>k.endsWith('Corner')).map(([,p])=>p)
   const x=Math.max(0,Math.floor(Math.min(...pts.map(p=>p.x))-6)),y=Math.max(0,Math.floor(Math.min(...pts.map(p=>p.y))-6))
   const right=Math.min(w,Math.ceil(Math.max(...pts.map(p=>p.x))+6)),bottom=Math.min(h,Math.ceil(Math.max(...pts.map(p=>p.y))+6))
   visual.push({k:'qr',x:x/scale,y:y/scale,w:(right-x)/scale,h:(bottom-y)/scale})
   for(let j=y;j<bottom;j++)copy.fill(255,(j*w+x)*4,(j*w+right)*4)
  }
 }
 return visual
}
export function detBoxes(values,w,h,imgW,imgH){
 const mask=new Uint8Array(w*h)
 for(let i=0;i<mask.length;i++)mask[i]=values[i]>.265?1:0
 const boxes=[]
 components(mask,w,h,({x0,x1,y0,y1,cx,cy,slope},points)=>{
  if(points.length<10||x1-x0<3||y1-y0<2)return
  if(x1-x0<(y1-y0)*1.35||Math.abs(slope)>.75)slope=0
  let score=0,top=Infinity,bottom=-Infinity
  for(const i of points){score+=values[i];const v=((i/w)|0)-slope*(i%w-cx);top=Math.min(top,v);bottom=Math.max(bottom,v)}
  if(score/points.length<.455)return
  const width=x1-x0+1,height=bottom-top+1,pad=Math.min(width,height)*.63
  const sx=imgW/w,sy=imgH/h
  boxes.push({cx:(x0+x1+1)/2*sx,cy:(top+bottom+1)/2*sy,width:(width+pad*2)*sx,height:(height+pad*2)*sy,angle:Math.atan(slope*sy/sx)})
 })
 return boxes
}
export function cropLines(image,boxes){
 const items=[]
 let canvas=new OffscreenCanvas(512,48),ctx=canvas.getContext('2d',{willReadFrequently:true})
 for(const box of boxes){
  const {cx,cy,width,height,angle}=box
  const cw=Math.max(12,Math.min(2048,Math.round(48*width/height)))
  if(canvas.width<cw){canvas=new OffscreenCanvas(Math.ceil(cw/64)*64,48);ctx=canvas.getContext('2d',{willReadFrequently:true})}
  ctx.save()
  ctx.fillStyle='white';ctx.fillRect(0,0,cw,48)
  ctx.beginPath();ctx.rect(0,0,cw,48);ctx.clip()
  ctx.translate(cw/2,24);ctx.scale(cw/width,48/height);ctx.rotate(-angle);ctx.drawImage(image,-cx,-cy)
  ctx.restore()
  items.push({rgba:new Uint8Array(ctx.getImageData(0,0,cw,48).data.buffer),w:cw,h:48})
 }
 return items
}
export const quality=words=>words.reduce((s,w)=>s+w.confidence**3*Math.min(26,w.text.length),0)
export const unclear=words=>!words.length||words.reduce((n,w)=>n+w.confidence,0)/words.length<.71
export function mapRotated(words,imgW,imgH,turn){
 return words.map(b=>{
  if(turn===2)return {...b,x:imgW-b.x-b.w,y:imgH-b.y-b.h,whole:true}
  const x=turn===1?b.y:imgW-b.y-b.h,y=turn===1?imgH-b.x-b.w:b.x
  return {...b,x,y,w:b.h,h:b.w,whole:true}
 })
}
