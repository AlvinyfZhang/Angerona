import {readPage} from './multilingual.mjs'
import {run} from './bridge.mjs'
import {headerKind} from './rules.mjs'
import {PDFDocument} from 'pdf-lib'
import * as pdfjs from 'pdfjs-dist'
import UTIF from 'utif'
const assets = new URL('./assets/',location.href).href
pdfjs.GlobalWorkerOptions.workerSrc=assets+'pdf.worker.mjs'
export const imageExt=['png','jpg','jpeg','webp','bmp','tif','tiff','avif']
function canvasOf(w,h,clear=true){
 if(w<1||h<1||w*h>50000000||w>26000||h>26000)throw Error('图片分辨率过高或尺寸无效，请缩小后导入')
 const c=document.createElement('canvas');c.width=w;c.height=h
 const ctx=c.getContext('2d')
 if(clear){ctx.fillStyle='white';ctx.fillRect(0,0,w,h)}
 return ctx
}
const toBlob=(c,type='image/png',quality=.95)=>new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(Error('图片编码失败')),type,quality))
const bytes=async blob=>new Uint8Array(await blob.arrayBuffer())
const limits=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
function textRows(items,doc,page,ocr){
 const pg=doc.pages[page]
 const ordered=[...items].sort((a,b)=>a.y+a.h/2-b.y-b.h/2)
 const rows=[]
 for(const box of ordered){
  let row=rows.at(-1)
  if(!row||ocr&&box.whole||Math.abs(row.center-(box.y+box.h/2))>Math.max(row.h,box.h)*.43){
    row={center:box.y+box.h/2,h:box.h,items:[]};rows.push(row)
  }
  row.items.push(box)
 }
 let columns=[],previousBottom=0
 for(const row of rows){
   row.items.sort((a,b)=>a.x-b.x)
   const regions=[]
   let text='',prev
   for(const box of row.items){
     const gap=prev?box.x-prev.x-prev.w:0
     if(prev&&gap>Math.min(box.h,prev.h)*.36)text+=gap>box.h*1.4?'\t':' '
     const a=text.length
     text+=box.text;regions.push({...box,a,b:text.length})
     prev=box
   }
   const fields=[],heads=regions.map(r=>headerKind(r.text)),num=heads.filter(Boolean).length
   if(num>=2&&num>=regions.length*.55){
     columns=regions.map((r,i)=>({x:r.x+r.w/2,left:r.x,k:heads[i]}))
   }else{
     if(row.center-previousBottom>row.h*3.7||regions.length<2)columns=[]
     regions.forEach((r,i)=>{
      if(heads[i])return
      let k=heads[i-1]
      if(columns.length){
       const distance=c=>Math.min(Math.abs(c.x-r.x-r.w/2),Math.abs(c.left-r.x))
       const near=columns.reduce((a,b)=>distance(a)<distance(b)?a:b)
       if(distance(near)<Math.max(r.h*2,r.w*.6))k=near.k||k
      }
      if(k)fields.push({a:r.a,b:r.b,k:k==='party'?'org':k,via:'表格字段'})
     })
   }
   previousBottom=row.center+row.h/2
   if(text.trim())doc.blocks.push({text,regions,fields,ocr,page,where:pg.label,section:pg.label})
 }
}
const corner=(tx,x,y)=>({x:tx[4]+x*tx[0]+y*tx[2],y:tx[5]+x*tx[1]+y*tx[3]})
// Retain advances from the source font where one PDF drawing command matches
// the extracted string. This avoids estimating CJK / Latin widths with a fallback font.
function fontWidths(op){
 const index=new Map()
 for(let k=0;k<op.fnArray.length;k++){
   if(op.fnArray[k]!==pdfjs.OPS.showText)continue
   const glyphs=op.argsArray[k]?.[0]
   if(!Array.isArray(glyphs))continue
   let t='',x=0,ok=true
   const widths=[0]
   for(const glyph of glyphs){
     if(typeof glyph==='number'){x-=glyph;continue}
     const char=glyph?.unicode
     if(!char||!Number.isFinite(glyph.width)){ok=false;break}
     t+=char
     for(let i=1;i<=char.length;i++)widths.push(x+glyph.width*i/char.length)
     x+=glyph.width
   }
   if(ok&&x>0&&t.length>1)index.set(t,widths.map(w=>w/widths.at(-1)))
 }
 return index
}
function pdfBoxes(content,viewport,op){
 const advances=fontWidths(op)
 const list=[]
 for(const item of content.items){
   const s=item.str
   if(!s?.trim())continue
   const tx=pdfjs.Util.transform(viewport.transform,item.transform)
   const u=Math.hypot(tx[0],tx[1]),h=Math.hypot(tx[2],tx[3])
   if(!u||!h||!item.width)continue
   const len=item.width*viewport.scale/u
   const pts=[corner(tx,0,-.26),corner(tx,len,-.26),corner(tx,len,.96),corner(tx,0,.96)]
   const x=Math.min(...pts.map(v=>v.x)),y=Math.min(...pts.map(v=>v.y))
   list.push({x,y,w:Math.max(...pts.map(v=>v.x))-x,h:Math.max(...pts.map(v=>v.y))-y,
     text:s,positions:advances.get(s),whole:Math.abs(tx[1])>.02||Math.abs(tx[2])>.02||item.dir!=='ltr'||tx[0]<0})
 }
 return list
}
export async function registerPage(doc,ctx,label,opts={}){
 const page=doc.pages.length,{width,height}=ctx.canvas
 if(page>=250)throw Error('单文件最多处理 250 页图片，请分批导入')
 const native=opts.native||[]
 const scan=opts.scan??true
 const result=scan?await readPage(ctx.canvas,doc.ocr,run):await run('image',{scan:false,bitmap:await createImageBitmap(ctx.canvas)})
 const blob=await toBlob(ctx.canvas,opts.pdf?'image/jpeg':'image/png',.97)
 if((doc.memory=(doc.memory||0)+blob.size)>420000000)throw Error('渲染后文件过大，请拆分处理')
 const entry={width,height,label,blob,pw:opts.pw||width*.75,ph:opts.ph||height*.75,manual:[],visual:result.visual,scan,issues:[]}
 doc.pages.push(entry)
 textRows(native,doc,page,false)
 const recognized=result.words.filter(box=>{
   if(native.length===0)return true
   const overlapping=native.filter(item=>Math.abs(item.y+item.h/2-box.y-box.h/2)<Math.max(box.h,item.h)*.5&&box.x<item.x+item.w&&item.x<box.x+box.w)
   const clean=s=>s.replace(/\s/g,'').toLowerCase()
   return !overlapping.length||!clean(overlapping.map(i=>i.text).join('')).includes(clean(box.text))
 })
 textRows(recognized,doc,page,true)
 if(result.uncertain)entry.issues.push('incomplete')
 if(result.failed)entry.issues.push('OCR 未完成，请手动框选')
 else if(!native.length&&!recognized.length)entry.issues.push('未读出文字，请手动框选')
 else if(recognized.some(r=>r.confidence<.78))entry.issues.push('部分文字识别置信度较低')
 if(entry.issues.length)doc.warnings.add('部分页面需人工复核')
 ctx.canvas.width=1;ctx.canvas.height=1
 return page
}
async function decodeRaster(doc,bytes,ext,status,label){
 if(ext==='tif'||ext==='tiff'){
   let pages=UTIF.decode(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length))
   if(!pages.length||pages.length>150)throw Error('不支持此 TIFF 文件')
   for(const ifd of pages){
    const idx=doc.pages.length+1
    status('正在识别 TIFF 第 '+idx+' 页')
    if((ifd.t256?.[0]||0)*(ifd.t257?.[0]||0)>42000000)throw Error('图片过大')
    UTIF.decodeImage(bytes.buffer,ifd)
    const ctx=canvasOf(ifd.width,ifd.height)
    ctx.putImageData(new ImageData(new Uint8ClampedArray(UTIF.toRGBA8(ifd)),ifd.width,ifd.height),0,0)
    await registerPage(doc,ctx,label||'第 '+idx+' 页')
   }
   return
 }
 let img
 try{img=await createImageBitmap(new Blob([bytes]))}catch{throw Error('图片解码失败，请导出为 PNG 或 JPEG 后重试')}
 const factor=Math.min(1,5400/Math.max(img.width,img.height),Math.sqrt(16500000/img.width/img.height))
 const ctx=canvasOf(Math.max(1,Math.round(img.width*factor)),Math.max(1,Math.round(img.height*factor)),!label)
 if(factor<1)doc.warnings.add('超大图片已等比缩小')
 ctx.drawImage(img,0,0,ctx.canvas.width,ctx.canvas.height);img.close()
 return await registerPage(doc,ctx,label||'图片 1')
}
export async function embeddedImage(doc,data,ext,status,label){
 return decodeRaster(doc,data,ext,status,label)
}
export async function readVisual(doc,data,ext,status){
 doc.kind='visual'
 if(ext!=='pdf'){
   status('正在识别图片文字与印章')
   await decodeRaster(doc,data,ext,status)
   doc.ext=doc.pages.length===1?'png':'pdf'
 }else{
   const task=pdfjs.getDocument({data,cMapUrl:assets+'cmaps/',cMapPacked:true,standardFontDataUrl:assets+'standard_fonts/',wasmUrl:assets+'wasm/',iccUrl:assets+'iccs/',isEvalSupported:false,disableAutoFetch:true,disableStream:true,useSystemFonts:true,enableXfa:false,stopAtErrors:true,verbosity:0})
   try{
    const pdf=await task.promise
    if(pdf.numPages>250)throw Error('PDF 超过 250 页，请先拆分文件')
    for(let i=1;i<=pdf.numPages;i++){
     status('正在读取第 '+i+' / '+pdf.numPages+' 页')
     const page=await pdf.getPage(i)
     const {width:pw,height:ph}=page.getViewport({scale:1})
     const viewport=page.getViewport({scale:Math.min(2.6,3600/Math.max(pw,ph),Math.sqrt(8500000/pw/ph))})
     const ctx=canvasOf(Math.ceil(viewport.width),Math.ceil(viewport.height))
     const content=await page.getTextContent({disableNormalization:true})
     const op=await page.getOperatorList({annotationMode:pdfjs.AnnotationMode.DISABLE})
     const native=pdfBoxes(content,viewport,op)
     const hasImage=op.fnArray.some(fn=>[pdfjs.OPS.paintImageXObject,pdfjs.OPS.paintInlineImageXObject,pdfjs.OPS.paintImageMaskXObject,pdfjs.OPS.paintImageXObjectRepeat,pdfjs.OPS.paintInlineImageXObjectGroup].includes(fn))
     const scan=(doc.ocr!=='auto'&&doc.ocr!=='quick')||hasImage||native.reduce((n,item)=>n+item.text.trim().length,0)<20||native.some(i=>/\ufffd|[\ue000-\uf8ff]/.test(i.text))
     await page.render({canvasContext:ctx,viewport,annotationMode:pdfjs.AnnotationMode.DISABLE,background:'#fff'}).promise
     if(scan)status('本地 OCR · 第 '+i+' / '+pdf.numPages+' 页')
     await registerPage(doc,ctx,'第 '+i+' 页',{native,scan,pw,ph,pdf:true})
     page.cleanup()
    }
   }catch(e){
    if(e.name==='PasswordException')throw Error('PDF 已加密，请先用密码另存为无密码副本')
    if(e.message.includes('页')||e.message.includes('渲染'))throw e
    throw Error('PDF 无法完整解析，请检查文件或重新导出')
   }finally{await task.destroy()}
 }
 doc.write=async options=>{
  if(doc.ext==='png')return bytes(await renderPage(doc,0,options))
  const pdf=await PDFDocument.create({updateMetadata:false})
  for(let i=0;i<doc.pages.length;i++){
    const {pw,ph}=doc.pages[i]
    const image=await pdf.embedJpg(await bytes(await renderPage(doc,i,options,'image/jpeg')))
    const page=pdf.addPage([pw,ph]);page.drawImage(image,{x:0,y:0,width:pw,height:ph})
  }
  return pdf.save({useObjectStreams:false})
 }
}
function bounded(r,page,pad=0){
 const x=limits(Math.floor(r.x-pad),0,page.width),y=limits(Math.floor(r.y-pad),0,page.height)
 return {x,y,w:Math.max(0,Math.min(page.width,Math.ceil(r.x+r.w+pad))-x),h:Math.max(0,Math.min(page.height,Math.ceil(r.y+r.h+pad))-y)}
}
let measure
function portion(box,h,ocr,full){
 const a=Math.max(box.a,h.a)-box.a,b=Math.min(box.b,h.b)-box.a
 if((a===0&&b===box.b-box.a)||box.whole||ocr&&full||box.h>box.w||box.h*1.3<Math.abs(box.h-box.w/box.text.length)*.5)return box
 if(box.positions){
   const margin=box.h*.12+1
   const left=Math.max(0,box.positions[a]*box.w-margin)
   const right=Math.min(box.w,box.positions[b]*box.w+margin)
   if(Number.isFinite(left)&&right>left)return {...box,x:box.x+left,w:right-left}
   return box
 }
 if(!measure){measure=canvasOf(1,1);measure.font='100px Arial, sans-serif'}
 const width=measure.measureText(box.text).width
 if(!width)return box
 const scale=box.w/width
 const left=scale*measure.measureText(box.text.slice(0,a)).width
 const right=scale*measure.measureText(box.text.slice(0,b)).width
 const margin=box.h*(ocr?.76:.28)+box.w*(ocr?.034:.012)
 return {...box,x:box.x+Math.max(0,left-margin),w:Math.min(box.w,right+margin)-Math.max(0,left-margin)}
}
export function pageRects(doc,pageIndex,options,showAll=false){
 const pg=doc.pages[pageIndex],rects=[]
 for(const hit of doc.hits){
   if(hit.page!==pageIndex||(!showAll&&options.ignored.has(hit.id)))continue
   if(hit.rect)rects.push({...bounded(hit.rect,pg),id:hit.id})
   else for(const reg of doc.blocks[hit.block].regions){
     if(reg.a<hit.b&&reg.b>hit.a){
      const block=doc.blocks[hit.block]
      const r=portion(reg,hit,block.ocr,options.full)
      rects.push({...bounded(r,pg,Math.max(2,reg.h*(block.ocr?.1:.04))),id:hit.id})
     }
   }
 }
 return rects.filter(r=>r.w&&r.h)
}
export async function renderPage(doc,i,options,type='image/png'){
 const pg=doc.pages[i],ctx=canvasOf(pg.width,pg.height,type==='image/jpeg')
 const bmp=await createImageBitmap(pg.blob)
 ctx.drawImage(bmp,0,0);bmp.close()
 ctx.fillStyle='#16191c'
 for(const r of pageRects(doc,i,options))ctx.fillRect(r.x,r.y,r.w,r.h)
 const out=await toBlob(ctx.canvas,type,.96)
 ctx.canvas.width=1
 return out
}
