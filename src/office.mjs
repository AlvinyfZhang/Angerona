import {unzipSync,zipSync,strToU8} from 'fflate'
import {embeddedImage,renderPage} from './visual.mjs'
import {headerKind} from './rules.mjs'

const enc=new TextDecoder('utf-8',{fatal:true})
const all=(root,name)=>Array.from(root.getElementsByTagNameNS('*',name))
const children=(el,name)=>Array.from(el.children).filter(n=>n.localName===name)
const attr=(el,key)=>Array.from(el.attributes).find(a=>a.localName===key)?.value||''
function ancestor(n,name){while(n?.parentElement){n=n.parentElement;if(n.localName===name)return n}}
function readXML(bytes){
 const s=enc.decode(bytes)
 if(/<!DOCTYPE|<!ENTITY/i.test(s))throw Error('文件含外部实体声明，无法安全读取')
 const xml=new DOMParser().parseFromString(s,'application/xml')
 if(xml.querySelector('parsererror'))throw Error('Office 文档结构损坏')
 const walker=xml.createTreeWalker(xml,NodeFilter.SHOW_COMMENT|NodeFilter.SHOW_PROCESSING_INSTRUCTION)
 const remove=[];while(walker.nextNode())remove.push(walker.currentNode)
 for(const node of remove)node.remove()
 return xml
}
function writeXML(xml){return strToU8(new XMLSerializer().serializeToString(xml))}
function openZip(data){
 if(data[0]!==80||data[1]!==75)throw Error('文件已加密或格式不符，请先另存为未加密的 Office 新格式')
 let total=0,count=0
 const seen=new Set()
 return unzipSync(data,{filter:f=>{
  if((total+=f.originalSize)>360000000||f.originalSize>90000000||++count>10000)throw Error('文件解压后过大，请拆分处理')
  if(f.name.includes('..')||f.name.startsWith('/')||f.name.includes('\\')||seen.has(f.name)||f.name==='__proto__')throw Error('Office 包含异常路径')
  seen.add(f.name)
  return !f.name.endsWith('/')
 }})
}
function allowed(name,kind){
 if(name==='[Content_Types].xml'||name==='_rels/.rels')return true
 if(/\/_rels\/[^/]+\.rels$/.test(name))return allowed(name.replace('/_rels/','/').slice(0,-5),kind)
 if(!name.startsWith(({docx:'word',pptx:'ppt',xlsx:'xl'})[kind]+'/'))return false
 if(/^[a-z]+\/(?:theme\/theme\d+\.xml|media\/[^/]+\.(?:png|jpe?g|bmp|webp|gif|tiff?|emf|wmf|svg))$/i.test(name))return true
 if(kind==='docx')return /^word\/(?:document|header\d*|footer\d*|styles|numbering|footnotes|endnotes|fontTable|settings|webSettings)\.xml$/.test(name)
 if(kind==='pptx')return /^ppt\/(?:presentation|presProps|tableStyles|slideLayouts\/slideLayout\d+|slideMasters\/slideMaster\d+|slides\/slide\d+)\.xml$/.test(name)
 return /^xl\/(?:workbook|styles|worksheets\/sheet\d+|drawings\/drawing\d+)\.xml$/.test(name)
}
function resolveTarget(name,t){
 const base=name.split('/').slice(0,-2)
 if(t.startsWith('/'))base.length=0
 for(const part of t.split('/')){
  if(part==='..')base.pop()
  else if(part!==''&&part!=='.')base.push(part)
 }
 try{return decodeURIComponent(base.join('/'))}catch{return ''}
}
const removeTags=new Set(('commentRangeStart commentRangeEnd commentReference annotationRef del delText delInstrText moveFrom moveFromRangeStart moveFromRangeEnd moveToRangeStart moveToRangeEnd customXmlDelRangeStart customXmlDelRangeEnd bookmarkStart bookmarkEnd permStart permEnd instrText fldChar proofErr dataBinding docVars mailMerge attachedTemplate trackRevisions rsids people recipients hyperlinkBase embedRegular embedBold embedItalic embedBoldItalic OLEObject oleObj object control controls objectEmbed objectLink altChunk subDoc printerSettings hlinkClick hlinkHover action extLst extLstMod notesMasterIdLst handoutMasterIdLst custShowLst externalReferences externalLink definedNames calcChain connections oleObjects legacyDrawing legacyDrawingHF headerFooter hyperlinks dataValidations conditionalFormatting drawingHF tableParts pivotCaches smartTags sortState autoFilter protection fileSharing sheetProtection workbookProtection customWorkbookViews customSheetViews scenarios phoneticPr webPublishItems webPublishing queryTable webPublishObjects pictureLocks textpath docPartList docPartObj sdtPr tags comment authors embeddedFontLst videoFile audioFile media contentPart sheetMetadata').split(' '))
function cleanXML(xml){
 for(const e of all(xml,'*')){
  const n=e.localName
  if(removeTags.has(n)||n.endsWith('PrChange')||n==='ext'&&attr(e,'uri')||n==='fldData'||n==='graphicData'&&/chart|diagram|oleObject/.test(attr(e,'uri'))){
    if(n==='graphicData')(ancestor(e,'drawing')||ancestor(e,'graphicFrame')||e).remove()
    else e.remove()
    continue
  }
  if(n==='vanish'||n==='webHidden'||n==='specVanish'){
    if(!/^(?:0|off|false)$/.test(attr(e,'val')))ancestor(e,'r')?.remove()
  }
  if(n==='cNvPr'&&/^(?:1|true)$/.test(attr(e,'hidden')))(ancestor(e,'sp')||ancestor(e,'pic')||ancestor(e,'graphicFrame'))?.remove()
  if(['ins','moveTo','hyperlink','fldSimple','customXml','smartTag'].includes(n)){e.replaceWith(...e.childNodes);continue}
  for(const a of [...e.attributes]){
   const k=a.localName
   if(['author','date','dateUtc','initials','descr','description','tooltip','title','alt','href','action','macro','creationId','userId','lastModifiedBy','company','codeName','tag','authorId','anchor','storeItemID','dest','link','sourceFileName','publishTarget','caption','sourceName','spid'].includes(k)||k.startsWith('rsid')||k==='src'&&/^(?:https?:|file:|data:)/i.test(a.value)){
    e.removeAttributeNode(a)
   }
   if(k==='name'&&['cNvPr','docPr','cSld','theme','clrScheme','fontScheme','fmtScheme','tableStyle','pic','sp'].includes(n))a.value='Object'+(attr(e,'id')||'')
   if(k==='fmla'||k==='formula')e.removeAttributeNode(a)
   if(n==='docVar'||n==='alias'||n==='dataBinding'||n==='customXmlPr')e.remove()
   if(n==='lvlText'&&k==='val'&&/[\w\u3400-\u9fff]{4,}/.test(a.value))a.value='•'
   if(n==='numFmt'&&k==='formatCode'&&/"[^"]*[\u3400-\u9fff\w]{3,}[^"]*"/.test(a.value))a.value='General'
  }
 }
}
function paragraphBlocks(doc,xml,section){
 let para=0,allBlocks=[],handled=new Set()
 const unit=(elems,position)=>{
   let text='',runs=[]
   for(const el of elems){
     let sep=el.localName!=='t'&&el.localName!=='v'
     const str=sep?(el.localName==='tab'?'\t':'\n'):el.textContent
     const a=text.length;text+=str
     if(!sep){runs.push({el,a,b:text.length,raw:str});handled.add(el)}
   }
   if(!text.trim())return
   const block={text,section,where:section+' · '+position,runs}
   allBlocks.push(block);doc.blocks.push(block)
   return block
 }
 const cells=new Map()
 for(const p of all(xml,'p')){
   const elements=all(p,'*').filter(n=>['t','tab','br','cr'].includes(n.localName)&&ancestor(n,'p')===p&&!ancestor(n,'tabs'))
   const block=unit(elements,++para)
   const cell=ancestor(p,'tc')
   if(block&&cell){
    if(!cells.has(cell))cells.set(cell,[])
    cells.get(cell).push(block)
   }
 }
 for(const t of all(xml,'t'))if(!handled.has(t)&&t.textContent.trim())unit([t],++para)
 for(const table of all(xml,'tbl')){
   const rows=children(table,'tr').map(tr=>children(tr,'tc').map(tc=>cells.get(tc)||[]))
   applyHeaders(rows)
 }
 return allBlocks
}
export function applyHeaders(rows){
 const columns=new Map()
 for(const row of rows){
   const kinds=row.map(cell=>cell.length===1?headerKind(cell[0].text):null)
   let populated=kinds.filter(Boolean).length
   if(populated>=2&&populated>=row.length*.6){
    columns.clear();kinds.forEach((k,i)=>{if(k)columns.set(i,k)});continue
   }
   if(populated===1&&row.filter(c=>c.length).length===1){const i=kinds.findIndex(Boolean);columns.set(i,kinds[i]);continue}
   row.forEach((cell,i)=>{
     if(kinds[i])return
     const kind=kinds[i-1]||columns.get(i)
     if(kind)for(const block of cell)block.hint=kind
   })
 }
}
function xlsxBlocks(doc,xml,section,strings){
 const hidden=[]
 for(const col of all(xml,'col'))if(/^(1|true)$/.test(attr(col,'hidden')))hidden.push([+attr(col,'min'),+attr(col,'max')])
 const rows=[]
 for(const row of all(xml,'row')){
  if(/^(1|true)$/.test(attr(row,'hidden'))){row.remove();continue}
  const cells=[]
  for(const c of children(row,'c')){
    const ref=attr(c,'r'),type=attr(c,'t')
    const col=[...ref.replace(/\d/g,'')].reduce((sum,ch)=>sum*26+ch.charCodeAt(0)-64,0)||cells.length+1
    if(col>16384)throw Error('工作表列号异常')
    if(hidden.some(([l,r])=>col>=l&&col<=r)){c.remove();continue}
    let text=children(c,'v')[0]?.textContent||''
    if(type==='s')text=strings[Number(text)]||''
    if(type==='inlineStr')text=all(c,'t').filter(t=>!ancestor(t,'rPh')).map(n=>n.textContent).join('')
    if(!text&&children(c,'f').length)text='〔公式已移除〕'
    const numeric=(!type||['n','b','d','e'].includes(type))&&text!=='〔公式已移除〕'
    c.replaceChildren()
    for(const key of ['cm','vm','ph'])c.removeAttribute(key)
    if(!text){c.removeAttribute('t');continue}
    const block={text,section,where:section+' · '+ref,cell:c,ref,numeric,styleType:type}
    doc.blocks.push(block)
    cells[col-1]=[block]
  }
  if(cells.length)rows.push(cells)
 }
 applyHeaders(rows)
}
function applyRunText(block,spans){
 const texts=block.runs.map(r=>r.raw)
 for(const hit of [...spans].reverse()){
  let started=false
  block.runs.forEach((r,i)=>{
    if(r.b<=hit.a||r.a>=hit.b||r.a===r.b)return
    texts[i]=texts[i].slice(0,Math.max(0,hit.a-r.a))+(started?'':hit.replacement)+texts[i].slice(Math.min(r.b,hit.b)-r.a)
    started=true
  })
 }
 block.runs.forEach(({el},i)=>{
   el.textContent=texts[i]
   if(/^\s|\s$/.test(texts[i]))el.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve')
 })
}
function applyCellText(block,value){
 const {cell:c,numeric,styleType}=block
 const make=name=>c.ownerDocument.createElementNS(c.namespaceURI,c.prefix?c.prefix+':'+name:name)
 c.replaceChildren()
 if(numeric&&value===block.text){
  if(styleType)c.setAttribute('t',styleType);else c.removeAttribute('t')
  const v=make('v');v.textContent=value;c.appendChild(v)
 }else{
  c.setAttribute('t','inlineStr')
  const i=make('is'),t=make('t');t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve')
  t.textContent=value;i.appendChild(t);c.appendChild(i)
 }
}
function description(path){
 if(path.endsWith('/document.xml'))return '正文'
 if(path.includes('/header'))return '页眉'
 if(path.includes('/footer'))return '页脚'
 if(path.includes('footnotes'))return '脚注'
 if(path.includes('endnotes'))return '尾注'
 if(path.includes('Layout'))return '版式 '+path.match(/\d+/)?.[0]
 if(path.includes('Master'))return '母版 '+path.match(/\d+/)?.[0]
 if(path.includes('/slides/'))return '幻灯片 '+path.match(/\d+/)?.[0]
 if(path.includes('drawings'))return '图形文字'
 return '其他文字'
}
export async function readOffice(doc,data,kind,status){
 doc.kind='office'
 const raw=openZip(data),xmls=new Map(),pics=new Map(),hidden=new Set(),sheets=new Map()
 if(!raw['[Content_Types].xml']||!raw['_rels/.rels']||!raw[({docx:'word/document.xml',pptx:'ppt/presentation.xml',xlsx:'xl/workbook.xml'})[kind]])throw Error('不是支持的 Office 文件')
 let strings=[]
 if(raw['xl/sharedStrings.xml'])strings=all(readXML(raw['xl/sharedStrings.xml']),'si').map(si=>all(si,'t').filter(t=>!ancestor(t,'rPh')).map(t=>t.textContent).join(''))
 const kept=new Set(Object.keys(raw).filter(name=>allowed(name,kind)))
 for(const name of kept)if(!name.includes('/media/'))xmls.set(name,readXML(raw[name]))
 const rels=new Map()
 for(const [name,xml] of xmls)if(name.endsWith('.rels')){
  const map=new Map();rels.set(name,map)
  for(const r of all(xml,'Relationship')){
    const file=resolveTarget(name,attr(r,'Target'))
    if(!kept.has(file)||attr(r,'TargetMode').toLowerCase()==='external'||/hyperlink|externalLink|oleObject|attachedTemplate/.test(attr(r,'Type'))){r.remove();continue}
    map.set(attr(r,'Id'),{file,r})
  }
 }
 for(const name of kept){
  if(kind==='pptx'&&name.match(/^ppt\/slides\/slide\d+\.xml$/)&&/^(0|false)$/.test(attr(xmls.get(name).documentElement,'show')))hidden.add(name)
 }
 if(kind==='xlsx'||kind==='pptx'){
   const root=kind==='xlsx'?'xl/workbook.xml':'ppt/presentation.xml', main=xmls.get(root)
   const map=rels.get(root.replace('/','/_rels/')+'.rels')
   let total=0
   for(const el of all(main,kind==='xlsx'?'sheet':'sldId')){
     const id=el.getAttribute('r:id')||[...el.attributes].find(a=>a.localName==='id'&&a.prefix)?.value
     const target=map?.get(id)?.file
     if(!target||hidden.has(target)||/hidden/i.test(attr(el,'state'))){el.remove();if(target)hidden.add(target);continue}
     total++
     if(kind==='xlsx'){el.setAttribute('name','Sheet'+total);sheets.set(target,'工作表 '+total)}
     else sheets.set(target,'幻灯片 '+total)
   }
   if(!total)throw Error('没有可处理的可见页面')
   if(kind==='xlsx'){
    for(const view of all(main,'workbookView')){view.setAttribute('activeTab','0');view.setAttribute('firstSheet','0')}
    for(const p of kept)if(/^xl\/worksheets\//.test(p)&&!p.endsWith('.rels')&&!sheets.has(p))hidden.add(p)
   }
 }
 const reachable=new Set(['[Content_Types].xml'])
 function visit(name){
   if(reachable.has(name)||hidden.has(name))return
   reachable.add(name)
   const rel=name?name.replace(/([^/]+)$/,'_rels/$1.rels'):'_rels/.rels'
   if(!rels.has(rel))return
   reachable.add(rel)
   for(const {file,r} of rels.get(rel).values()){
    if(hidden.has(file)){r.remove();continue}
    visit(file)
   }
 }
 visit('')
 for(const p of kept)if(!reachable.has(p)){kept.delete(p);xmls.delete(p)}
 const ct=xmls.get('[Content_Types].xml')
 const mediaNames=new Map()
 for(const o of all(ct,'Override'))if(!kept.has(attr(o,'PartName').slice(1)))o.remove()
 for(const d of all(ct,'Default'))if(/vbaProject|macroEnabled|oleObject|activeX/i.test(attr(d,'ContentType')))d.remove()
 let imageNumber=0
 for(const path of [...kept].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))){
   if(path.endsWith('.rels')||path==='[Content_Types].xml')continue
   if(path.includes('/media/')){
     const ext=path.split('.').pop().toLowerCase()
     status('正在检查内嵌图片 '+(++imageNumber))
     let pageIndex
     if(!['svg','emf','wmf','tif','tiff'].includes(ext)){
      try{pageIndex=await embeddedImage(doc,raw[path],ext,status,'内嵌图片 '+imageNumber)}catch(e){if(e.message==='已取消')throw e}
     }
     if(pageIndex===undefined)doc.warnings.add('无法读取的图片或矢量图已替换为空白')
     const mime=['jpg','jpeg'].includes(ext)?'image/jpeg':'image/png'
     const newPath=path.split('/')[0]+'/media/image'+imageNumber+(mime==='image/jpeg'?'.jpeg':'.png')
     mediaNames.set(path,newPath)
     {
       const node=ct.createElementNS(ct.documentElement.namespaceURI,'Override')
       for(const old of all(ct,'Override'))if(attr(old,'PartName')==='/'+path)old.remove()
       node.setAttribute('PartName','/'+newPath);node.setAttribute('ContentType',mime);ct.documentElement.appendChild(node)
     }
     pics.set(newPath,{pageIndex,mime})
     continue
   }
   const xml=xmls.get(path)
   cleanXML(xml)
   if(/^xl\/worksheets\//.test(path))xlsxBlocks(doc,xml,sheets.get(path),strings)
   else paragraphBlocks(doc,xml,sheets.get(path)||description(path))
 }
 for(const [relName,targets] of rels)for(const {file,r} of targets.values()){
    if(!mediaNames.has(file)||!kept.has(relName))continue
    const owner=relName.split('/').slice(0,-2)
    const dest=mediaNames.get(file).split('/')
    while(owner.length&&owner[0]===dest[0]){owner.shift();dest.shift()}
    r.setAttribute('Target','../'.repeat(owner.length)+dest.join('/'))
 }
 if(Object.keys(raw).some(p=>/charts|embeddings|diagrams|pivot|activex/i.test(p)))doc.warnings.add('图表、嵌入对象与数据连接已移除')
 if(hidden.size)doc.warnings.add('隐藏工作表或幻灯片已移除')
 if(kind==='xlsx')doc.warnings.add('公式转缓存值，工作表统一重命名')
 if(doc.pages.length)doc.warnings.add('请逐张复核内嵌图片')
 doc.write=async options=>{
   for(const block of doc.blocks){
     if(block.cell)applyCellText(block,block.output)
     else if(block.runs)applyRunText(block,block.spans)
   }
   const files={}
   for(const [name,xml] of xmls)files[name]=writeXML(xml)
   for(const [path,{pageIndex,mime}] of pics){
    if(pageIndex===undefined)files[path]=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='),c=>c.charCodeAt(0))
    else files[path]=new Uint8Array(await (await renderPage(doc,pageIndex,options,mime)).arrayBuffer())
   }
   return zipSync(files,{level:5})
 }
}
