import {englishTags} from './international.mjs'
import {guessLanguage} from './multilingual.mjs'
import {detect as detectEncoding} from 'chardet'
import {zipSync,strToU8,Zip,ZipPassThrough} from 'fflate'
import {readOffice,applyHeaders} from './office.mjs'
import {readVisual,imageExt} from './visual.mjs'
import {run} from './bridge.mjs'
import {buildMatcher,combine,detect,literalHits,shortNames,headerKind,normalize,categories} from './rules.mjs'
import {MAX_FILE_BYTES,MAX_BATCH_FILES,expandArchive} from './archive.mjs'
const texts=['txt','md','csv','tsv','log']
const office=['docx','xlsx','pptx']
export const extensions=[...office,'pdf',...texts,...imageExt]
export const uploadExtensions=[...extensions,'zip']
export {MAX_FILE_BYTES,MAX_BATCH_FILES,expandArchive}
function sampleBytes(bytes){
 if(bytes.length<=131072)return bytes
 const parts=[bytes.subarray(0,32768)]
 let firstHi=-1
 for(let i=32768;i<bytes.length;i++)if(bytes[i]>=0x80){firstHi=i;break}
 if(firstHi>=0)parts.push(bytes.subarray(firstHi,Math.min(bytes.length,firstHi+32768)))
 const mid=bytes.length>>1
 parts.push(bytes.subarray(mid,Math.min(bytes.length,mid+32768)))
 parts.push(bytes.subarray(Math.max(0,bytes.length-32768)))
 const out=new Uint8Array(parts.reduce((s,p)=>s+p.length,0))
 let off=0;for(const p of parts){out.set(p,off);off+=p.length}
 return out
}
export function decodeTextBytes(bytes){
 if(bytes[0]===0xff&&bytes[1]===0xfe)return new TextDecoder('utf-16le').decode(bytes)
 if(bytes[0]===0xfe&&bytes[1]===0xff)return new TextDecoder('utf-16be').decode(bytes)
 const samp=sampleBytes(bytes)
 let bad=0,hasHi=false
 for(let i=0;i<samp.length;i++){
  const b=samp[i]
  if(b>=0x80)hasHi=true
  if(b===0||(b<9||(b>13&&b<32&&b!==27)))bad++
 }
 if(bad>Math.max(8,samp.length*.01))throw Error('该文件不是受支持的纯文本')
 const clean=s=>s.includes('\0')?s.replace(/\0+/g,''):s
 try{return clean(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{
  const detected=detectEncoding(samp)
  const low=(detected||'').toLowerCase()
  const candidates=[]
  if(detected&&!(hasHi&&/^(?:ascii|iso-8859-1|windows-1252)$/.test(low)))candidates.push(detected)
  candidates.push('gb18030','big5','shift_jis','euc-kr','windows-1252')
  for(const name of candidates){
   try{return clean(new TextDecoder(name,{fatal:true}).decode(bytes))}catch{}
  }
  throw Error('该文件不是受支持的纯文本')
 }
}
function csvRows(s,sep){
 const rows=[];let row=[],str='',quoted=false
 for(let i=0;i<s.length;i++){
   let ch=s[i]
   if(ch==='"'){
     if(quoted&&s[i+1]==='"'){str+=ch;i++}
     else if(quoted||!str)quoted=!quoted
     else str+=ch
   }else if(!quoted&&(ch===sep||ch==='\n'||ch==='\r')){
     row.push(str);str=''
     if(ch!==sep){rows.push(row);row=[];if(ch==='\r'&&s[i+1]==='\n')i++}
   }else str+=ch
 }
 if(quoted)throw Error('CSV 引号没有配对，请先检查原表')
 if(str||row.length)rows.push([...row,str])
 return rows
}
function readText(doc,data,ext){
 const text=decodeTextBytes(data)
 if(text.length>15000000)throw Error('文本超过 1500 万字，请拆分后再试')
 const newline=text.includes('\r\n')?'\r\n':'\n'
 if(['csv','tsv'].includes(ext)){
   doc.kind='table'
   const sep=ext==='tsv'?'\t':','
   const rows=csvRows(text,sep).map((r,i)=>r.map((text,j)=>{
     const block={text,section:'表格',where:'第 '+(i+1)+' 行 · 第 '+(j+1)+' 列',ref:(i+1)+' 行 '+(j+1)+' 列'}
     doc.blocks.push(block);return block
   }))
   applyHeaders(rows.map(row=>row.map(b=>[b])))
   doc.write=async()=>strToU8('\ufeff'+rows.map(row=>row.map(b=>{
     let value=b.output
     if(/^\s*[=+@-]/.test(value)&&!/^[-+]?\d+(\.\d+)?$/.test(value))value="'"+value
     return '"'+value.replaceAll('"','""')+'"'
   }).join(sep)).join(newline))
 }else{
   doc.kind='text'
   doc.blocks=text.split(/\r\n|\r|\n/).map((text,i)=>({text,section:'正文',where:'第 '+(i+1)+' 行'}))
   doc.write=async()=>strToU8(doc.blocks.map(b=>b.output).join(newline))
 }
}
async function recognize(doc,status){
 let count=0
 const blocks=doc.blocks
 for(const b of blocks){
   b.model=[]
   if((count+=b.text.length)>20000000||blocks.length>400000)throw Error('文本或单元格过多，请拆分后再试')
 }
 const nerCharCap=260000
 for(const multi of [false,true]){
 let offset=0,processedChars=0
 while(offset<blocks.length&&processedChars<nerCharCap){
   let size=0,subset=[],map=[]
   while(offset<blocks.length&&size<16000&&subset.length<320&&processedChars<nerCharCap){
     const b=blocks[offset++]
     const eligible=multi?(/(?!\p{Script=Han})[\p{L}]{2,}/u.test(b.text)&&(!/\p{Script=Han}/u.test(b.text)||/[ぁ-ヿ\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Greek}\p{Script=Hebrew}\p{Script=Devanagari}\p{Script=Thai}]|[A-Za-z]{2,}/u.test(b.text))):/\p{Script=Han}/u.test(b.text)
     if(!eligible||headerKind(b.text)||(b.hint&&b.text.length<=600))continue
     for(let pos=0;pos<b.text.length;pos+=1500){
      subset.push(normalize(b.text.slice(pos,pos+1540)));map.push([b,pos])
     }
     size+=b.text.length;processedChars+=b.text.length
   }
   if(!subset.length)continue
   status('分析人名与单位 · '+Math.floor(offset/blocks.length*100)+'%')
   try{
    const rows=await run(multi?'international':'ner',subset)
    rows.forEach((row,i)=>{
     const [b,pos]=map[i]
     b.model.push(...row.map(h=>({...h,a:h.a+pos,b:h.b+pos})))
    })
   }catch(e){
    if(e.message==='已取消')throw e
    doc.warnings.add('本地实体模型未完成，已使用规则，请人工核对')
    break
   }
 }
 }
}
function baseRules(doc){
 let key=false
 const dict=new Map()
 doc.blocks.forEach((b,index)=>{
   const prev=doc.blocks[index-1]
   if(prev&&prev.section===b.section&&!b.ref&&!b.hint&&b.text.length<120&&prev.text.trim().length<30&&(!b.page||prev.page===b.page)){
    if(/[:：]\s*$/.test(prev.text)||b.ocr||prev.ocr)b.hint=headerKind(prev.text)
   }
   if(/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(b.text))key=true
   b.base=b.fields?[...b.fields]:[]
   if(key&&b.text)b.base.push({a:0,b:b.text.length,k:'secret',via:'密钥块'})
   if(/-----END [A-Z0-9 ]*PRIVATE KEY-----/.test(b.text))key=false
   for(let i=0;i<b.text.length;i+=1300){
    const found=detect(b.text.slice(i,i+1500),b.hint,b.model.filter(h=>h.a>=i&&h.b<=i+1500).map(h=>({...h,a:h.a-i,b:h.b-i})))
    b.base.push(...found.map(h=>({...h,a:h.a+i,b:h.b+i})))
   }
   b.base=combine(b.base)
   if(b.ocr)for(const r of b.regions){
    if(!b.base.some(h=>h.a<r.b&&h.b>r.a)&&(r.confidence<.68||/[@©]|[+＋]?[\p{Nd}(). -]{9,}|[\p{L}.]{1,40}[:：]\s*\S/gu.test(r.text)))b.base.push({k:'uncertain',a:r.a,b:r.b,via:'incompleteOCR'})
   }

   for(const h of b.base){
    const v=b.text.slice(h.a,h.b)
    if(h.score!=null&&h.score<.72)continue
    if(['person','org','project','secret','code','tax','email','id','phone','address','bank'].includes(h.k)&&v.length>=2&&v.length<=70&&
      (v.length>4||!['address','code','bank','secret'].includes(h.k))&&!/^[\d\s]{1,6}$/.test(v)&&!headerKind(v)&&!dict.has(v))dict.set(v,h.k)
   }
 })
 // Two adjoining lines can form one token in scans or a forced line break.
 for(let i=1;i<doc.blocks.length;i++){
  let left=doc.blocks[i-1],right=doc.blocks[i]
  if(left.section!==right.section||left.page!==right.page||left.ref||right.ref||!left.text||!right.text||left.ocr!==right.ocr)continue
  const a=left.text.slice(-80),b=right.text.slice(0,80)
  if(/[。;；，,：:!?！]$/.test(a.trim()))continue
  const spans=detect(a+b).filter(h=>h.a<a.length&&h.b>a.length&&['email','phone','id','tax','secret','money','bank','code'].includes(h.k))
  for(const h of spans){
   if(right.base.some(t=>t.a===0&&t.k===h.k))continue
   if(left.base.some(t=>t.b===left.text.length)&&!(h.k==='secret'&&/^[a-zA-Z0-9_+=.-]{5,}$/.test(b.trim()))&&!(h.k==='email'&&/^[a-z0-9.-]+/i.test(b)))continue
   left.base.push({...h,a:left.text.length-a.length+h.a,b:left.text.length,via:'跨行'})
   right.base.push({...h,a:0,b:h.b-a.length,via:'跨行'})
  }
 }
 // Aho-Corasick single-pass propagation with ASCII word-boundary guard.
 const ac=buildMatcher([...dict],true)
 for(const b of doc.blocks){
  if(ac&&b.text.length>=2){
   const extra=ac.search(b.text)
   if(extra.length)b.base=combine([...b.base,...extra])
  }
  delete b.model
 }
}
function replaceText(b,options){
 let value=b.text
 const spanMap=new Map()
 b.spans=b.hits.filter(h=>!options.ignored.has(h.id)).map(h=>{
  const replacement=options.style==='black'?'█'.repeat(Math.max(1,Math.min(120,[...h.value].length))):options.english?'['+(englishTags[h.k]||'Redacted')+' '+h.number+']':'〔'+(shortNames[h.k]||'隐藏')+h.number+'〕'
  const sp={...h,replacement}
  spanMap.set(h.id,replacement)
  return sp
 })
 b.spanMap=spanMap
 for(let i=b.spans.length-1;i>=0;i--){const h=b.spans[i];value=value.slice(0,h.a)+h.replacement+value.slice(h.b)}
 b.output=value
}
const anchorOf=(bIdx,k,val)=>bIdx+'|'+k+'|'+normalize(val).replace(/\s+/g,'')
export function refresh(doc){
 const {options}=doc
 doc._rev=(doc._rev||0)+1
 const customKey=options.custom.join('\0')
 const rebuildHits=doc._customKey!==customKey||!doc._hitsBuilt
 if(!options.ignoredAnchors)options.ignoredAnchors=new Set()
 if(doc.hits?.length){
  for(const h of doc.hits){
   if(h.block==null)continue
   const anc=anchorOf(h.block,h.k,h.value)
   if(options.ignored.has(h.id))options.ignoredAnchors.add(anc)
   else options.ignoredAnchors.delete(anc)
  }
 }
 doc.hits=[]
 const byPage=new Map()
 const pushHit=h=>{
  doc.hits.push(h)
  if(h.page!=null){
   if(!byPage.has(h.page))byPage.set(h.page,[])
   byPage.get(h.page).push(h)
  }
 }
 if(rebuildHits){
  const numbers={},values=new Map()
  const customMatcher=buildMatcher(options.custom.map(v=>[v,'custom']),false)
  doc.blocks.forEach((b,i)=>{
   const extra=customMatcher?customMatcher.search(b.text):[]
   b.hits=(extra.length?combine([...b.base,...extra]):b.base).map(h=>{
    const value=b.text.slice(h.a,h.b),key=h.k+'|'+normalize(value).replace(/\s/g,'')
    if(!values.has(key)){numbers[h.k]=(numbers[h.k]||0)+1;values.set(key,numbers[h.k])}
    const id='b'+i+'-'+h.a+'-'+h.b+'-'+h.k
    const anc=anchorOf(i,h.k,value)
    if(h.k!=='custom'&&options.ignoredAnchors.has(anc))options.ignored.add(id)
    return {...h,number:values.get(key),value,id,block:i,page:b.page,where:b.where}
   })
   for(const h of b.hits)pushHit(h)
   replaceText(b,options)
  })
  doc._customKey=customKey;doc._hitsBuilt=true
 }else{
  for(const b of doc.blocks){
   for(const h of b.hits)pushHit(h)
   replaceText(b,options)
  }
 }
 doc.pages.forEach((pg,page)=>{
   pg.visual.forEach((rect,i)=>pushHit({page,rect,k:rect.k,id:'v'+page+'-'+i,value:categories[rect.k]+' '+(i+1),where:pg.label,via:'图像检测'}))
   pg.manual.forEach((rect,i)=>pushHit({page,rect,k:'manual',id:rect.id,value:'补充区域 '+(i+1),where:pg.label,via:'手动框选'}))
 })
 doc._hitsByPage=byPage
 doc.total=doc.hits.filter(h=>!options.ignored.has(h.id)).length
 return doc
}
export async function readFile(file,status=()=>{},ocr='auto'){
 const ext=file.name.toLowerCase().split('.').pop()
 if(!extensions.includes(ext))throw Error(['ppt','xls','doc','rtf','wps','et','dps','docm','xlsm','pptm'].includes(ext)?'请先另存为 DOCX、XLSX、PPTX 或 PDF':'暂不支持此格式，请转换为 PDF、PNG 或纯文本')
 if(file.size>MAX_FILE_BYTES)throw Error('文件超过 1 GB，请先拆分')
 if(!file.size)throw Error('文件是空的')
 const doc={ocr,name:file.archivePath||file.name,kind:'',ext,pages:[],blocks:[],warnings:new Set(),options:{ignored:new Set(),ignoredAnchors:new Set(),custom:[],style:'tag',full:true}}
 const data=new Uint8Array(await file.arrayBuffer())
 status('正在读取文件')
 if(office.includes(ext))await readOffice(doc,data,ext,status)
 else if(texts.includes(ext))readText(doc,data,ext)
 else await readVisual(doc,data,ext,status)
 if(!doc.pages.length&&!doc.blocks.some(b=>b.text.trim()))throw Error('文件中没有可读取的内容')
 doc.language=guessLanguage(doc.blocks)
 doc.options.english=doc.language!=='cmn'&&(doc.language==='jpn'||!doc.blocks.some(b=>/\p{Script=Han}/u.test(b.text)))
 if(doc.language!=='cmn')doc.warnings.add('quickCheck')
 await recognize(doc,status)
 status('正在核对敏感内容')
 baseRules(doc)
 return refresh(doc)
}
export async function exportDoc(doc){
 refresh(doc)
 const result=await doc.write(doc.options)
 if(!result?.length)throw Error('生成文件失败')
 return result
}
export async function exportZip(docs){
 const map={}
 for(let i=0;i<docs.length;i++){
   map[(docs[i].options.english?'Redacted_':'脱敏_')+String(i+1).padStart(3,'0')+'.'+docs[i].ext]=await exportDoc(docs[i])
 }
 return zipSync(map,{level:0})
}
export async function exportZipStream(docs,writeChunk){
 const chunks=[]
 let err=null
 const zipper=new Zip((e,data)=>{if(e)err=e;else if(data.length)chunks.push(data)})
 const flush=async()=>{
  if(err)throw err
  while(chunks.length){if(!await writeChunk(chunks.shift()))throw Error('写入失败')}
 }
 for(let i=0;i<docs.length;i++){
  const name=(docs[i].options.english?'Redacted_':'脱敏_')+String(i+1).padStart(3,'0')+'.'+docs[i].ext
  const bytes=await exportDoc(docs[i])
  const entry=new ZipPassThrough(name)
  zipper.add(entry)
  const step=4*1024*1024
  for(let off=0;off<bytes.length;off+=step){
   entry.push(bytes.subarray(off,Math.min(bytes.length,off+step)),off+step>=bytes.length)
   await flush()
  }
 }
 zipper.end()
 await flush()
}
