import {createWorker,OEM,PSM} from 'tesseract.js'
import {franc} from 'franc'
import manifest from '../models/ocr-manifest.json'
const base=new URL('./assets/',location.href).href
const scripts={Arabic:'Arab',Armenian:'Armn',Bengali:'Beng',Canadian_Aboriginal:'Cans',Cherokee:'Cher',Cyrillic:'Cyrl',Devanagari:'Deva',Ethiopic:'Ethi',Fraktur:'Latf',Georgian:'Geor',Greek:'Grek',Gujarati:'Gujr',Gurmukhi:'Guru',HanS:'Hans',HanT:'Hant',Hangul:'Hang',Hebrew:'Hebr',Japanese:'Jpan',Kannada:'Knda',Khmer:'Khmr',Lao:'Laoo',Latin:'Latn',Malayalam:'Mlym',Myanmar:'Mymr',Oriya:'Orya',Sinhala:'Sinh',Syriac:'Syrc',Tamil:'Taml',Telugu:'Telu',Thaana:'Thaa',Thai:'Thai',Tibetan:'Tibt',Vietnamese:'Viet'}
const langCodes={chi_sim:'zh-Hans',chi_tra:'zh-Hant',aze_cyrl:'az-Cyrl',srp_latn:'sr-Latn',uzb_cyrl:'uz-Cyrl',kat_old:'ka',ita_old:'it',spa_old:'es',deu_latf:'de-Latf',frk:'de-Latf',cmn:'zh',arb:'ar',pes:'fa',zsm:'ms',npi:'ne',ekk:'et'}
export function languageName(code,lang='en'){
 if(!code||code==='und')return ''
 try{return new Intl.DisplayNames([lang],{type:'language'}).of(langCodes[code]||code)}catch{return code}
}
export function ocrList(lang){
 const models=[],script=[]
 const names=new Intl.DisplayNames([lang],{type:'script'})
 for(const id of Object.keys(manifest.files)){
  if(id==='osd')continue
  const key=id.replace(/_vert$/,'').replace(/^script_/,'')
  const isScript=id.startsWith('script_')
  const label=isScript?(key==='Vietnamese'?languageName('vi',lang):names.of(scripts[key])||key):languageName(key,lang)
  const suffix=id.endsWith('_vert')?(lang==='en'?' · vertical':lang==='zh-TW'?' · 直排':' · 竖排'):id.endsWith('_old')?' · '+id:''
  const code=isScript?key:id
  ;(isScript?script:models).push([id,label+suffix+' ('+code+')'])
 }
 for(const arr of [models,script])arr.sort((a,b)=>a[1].localeCompare(b[1],lang))
 return {models,script}
}
export function guessLanguage(blocks){
 const input=blocks.slice(0,450).map(b=>b.text.slice(0,300)).join(' ').slice(0,12000)
 if(/[ぁ-ヿ]/u.test(input))return 'jpn'
 if(/\p{Script=Hangul}/u.test(input))return 'kor'
 if((input.match(/\p{Script=Han}/gu)||[]).length>=Math.max(2,input.length*.1))return 'cmn'
 if(input.replace(/[^\p{L}]/gu,'').length<10)return 'und'
 return franc(input,{minLength:10})
}
let osd,current,active='',generation=0
const options={workerPath:base+'tess.worker.js',corePath:base+'tesseract-core-simd.wasm.js',langPath:base+'tessdata',workerBlobURL:false,gzip:true,cacheMethod:'none',errorHandler:()=>{}}
const boot=(model)=>createWorker(model,model==='osd'?OEM.TESSERACT_ONLY:OEM.LSTM_ONLY,{...options,legacyCore:true,legacyLang:true})
export function stopOCR(){
 generation++
 osd?.then(w=>w.terminate()).catch(()=>{})
 current?.then(w=>w.terminate()).catch(()=>{})
 osd=null;current=null;active=''
}
async function scriptOf(canvas){
 osd??=boot('osd')
 const engine=await osd
 await engine.setParameters({min_characters_to_try:'18',user_defined_dpi:'240'})
 const {data}=await engine.detect(canvas)
 const s=({Korean:'Hangul',Han:'HanS',Katakana:'Japanese',Hiragana:'Japanese',CJK:'HanS',Devanagari:'Devanagari',Bengali:'Bengali'})[data.script]||data.script
 return s&&scripts[s]?{script:s,conf:data.script_confidence||0}:null
}
function lines(blocks){
 const words=[]
 for(const b of blocks||[])for(const para of b.paragraphs||[])for(const line of para.lines||[]){
   const text=line.text?.trim()
   if(!text||!line.bbox)continue
   const {x0,y0,x1,y1}=line.bbox
   const rtl=/[\u0590-\u08ff]/.test(text)
   words.push({text,x:x0,y:y0,w:x1-x0,h:y1-y0,confidence:(line.confidence||0)/100,whole:rtl||y1-y0>x1-x0})
 }
 return words
}
const codeIsCJK=code=>/^(?:chi_|jpn|script_Han[ST]|script_Japanese)/.test(code)
async function tess(canvas,code){
 if(!Object.hasOwn(manifest.files,code)||code==='osd')throw Error('Invalid OCR code')
 if(active!==code){
   if(current)await current.then(w=>w.terminate()).catch(()=>{})
   active=code
   current=boot(code==='eng'||code.startsWith('script_')?code:code+'+eng')
 }
 const worker=await current
 await worker.setParameters({tessedit_pageseg_mode:code.endsWith('_vert')?PSM.SINGLE_BLOCK_VERT_TEXT:PSM.AUTO,preserve_interword_spaces:'1',user_defined_dpi:'240'})
 let result=await worker.recognize(canvas,{},{text:true,blocks:true})
 const main=lines(result.data.blocks)
 if(code.endsWith('_vert'))return main
 const weak=main.filter(r=>r.confidence<.58).length
 if(main.length>=5&&weak/main.length<.35)return main
 for(const mode of [PSM.SPARSE_TEXT,PSM.SINGLE_BLOCK]){
   if(mode===PSM.SINGLE_BLOCK&&main.length>8)break
   await worker.setParameters({tessedit_pageseg_mode:mode})
   result=await worker.recognize(canvas,{},{text:true,blocks:true})
   const extra=lines(result.data.blocks)
   for(const r of extra){
    const found=main.findIndex(v=>Math.abs(v.y+v.h/2-r.y-r.h/2)<Math.max(v.h,r.h)*.44&&v.x<r.x+r.w&&r.x<v.x+v.w)
    if(found<0)main.push(r)
    else if(r.confidence>main[found].confidence+.1&&r.w>=main[found].w*.86)main[found]=r
   }
 }
 return main
}
function mergePass(words,extra,choice){
 for(const r of extra){
  const i=words.findIndex(v=>Math.abs(v.y+v.h/2-r.y-r.h/2)<Math.max(v.h,r.h)*.48&&v.x<r.x+r.w&&r.x<v.x+v.w)
  if(i<0)words.push(r)
  else if(/\p{Script=Han}{2,}/u.test(r.text)&&r.confidence>.88&&(choice==='auto'||codeIsCJK(choice))&&r.w>=words[i].w*.8&&r.confidence>words[i].confidence){
   const old=words[i],x=Math.min(old.x,r.x),y=Math.min(old.y,r.y)
   words[i]={...r,x,y,w:Math.max(old.x+old.w,r.x+r.w)-x,h:Math.max(old.y+old.h,r.y+r.h)-y}
  }else if(/@|https?:|^\+\d/i.test(r.text)&&!/@|https?:|^\+\d/i.test(words[i].text)&&r.w>=words[i].w*.75){
   const old=words[i],x=Math.min(old.x,r.x),y=Math.min(old.y,r.y)
   words[i]={...r,x,y,w:Math.max(old.x+old.w,r.x+r.w)-x,h:Math.max(old.y+old.h,r.y+r.h)-y}
  }
 }
 return words
}
export async function readPage(canvas,choice,run){
 const epoch=generation
 const infer=async scan=>run('image',{bitmap:await createImageBitmap(canvas),scan})
 if(choice==='quick'||choice==='chi_sim'||choice==='chi_tra'){
  const res=await infer(true)
  if(res.words.length&&res.words.some(w=>w.confidence>.55))return res
  if(choice==='quick')return res
 }
 let detected=null,model=choice
 if(choice==='auto'){
  try{detected=await scriptOf(canvas)}catch{osd=null}
  if(epoch!==generation)throw Error('已取消')
  if(detected&&['HanS','HanT','Japanese'].includes(detected.script))return infer(true)
  if(detected&&detected.conf>=1.5&&detected.script!=='Latin'){
   model='script_'+detected.script
   try{
    const [vis,words]=await Promise.all([infer(false),tess(canvas,model)])
    if(epoch!==generation)throw Error('已取消')
    if(words.length)return {...vis,failed:false,words,uncertain:words.some(w=>w.confidence<.54),model}
   }catch{if(epoch!==generation)throw Error('已取消');active='';current=null}
  }
  model=detected?'script_'+detected.script:null
 }else if(!codeIsCJK(choice)){
  try{
   const [vis,words]=await Promise.all([infer(false),tess(canvas,model)])
   if(epoch!==generation)throw Error('已取消')
   if(words.length)return {...vis,failed:false,words,uncertain:false,model}
  }catch{if(epoch!==generation)throw Error('已取消');active='';current=null}
 }
 const found=await infer(true)
 if(choice==='auto'){
  const joined=found.words.map(b=>b.text).join(' ')
  const han=(joined.match(/[\u3400-\u9fffぁ-ヿ]/g)||[]).length
  if(han>=5&&han>joined.length*.18&&found.words.some(t=>t.confidence>.78))return found
  if(!detected&&found.words.length>=2){
   const avg=found.words.reduce((s,w)=>s+w.confidence,0)/found.words.length
   if(avg>.85&&/^[\x20-\x7e\u3400-\u9fffぁ-ヿ，。；：、（）【】《》“”‘’]+$/.test(joined))return found
  }
  if(!model)model='script_Latin'
 }
 if(epoch!==generation)throw Error('已取消')
 try{
  const words=await tess(canvas,model)
  if(words.length){
   if(choice==='auto'&&found.words.length&&!words.some(w=>w.confidence>.52)&&found.words.some(w=>w.confidence>.90))return {...found,uncertain:true}
   mergePass(words,found.words,choice)
   return {...found,failed:false,words,uncertain:choice==='auto'&&(!detected||words.some(w=>w.confidence<.54)),model}
  }
  return {...found,uncertain:true}
 }catch{
  if(epoch!==generation)throw Error('已取消')
  active='';current=null
  return {...found,uncertain:true,failed:!found.words.length}
 }
}
