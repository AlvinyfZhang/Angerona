import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Languages, AlertCircle, ArrowRight, BookOpen, Check, CheckCircle2, ChevronDown,ChevronRight,ChevronLeft,CircleHelp, CirclePlus, ClipboardPaste, CloudOff, Copy, Download, Eye, EyeOff, File as FileSymbol, FileCheck2, FileImage, FilePlus2, FileSliders,FileSpreadsheet, FileText, Files, FolderInput, Image, Info, ListChecks, LoaderCircle, LockKeyhole, Minus, MousePointer2, PanelLeftClose,PanelLeftOpen, Plus, Presentation, RotateCcw, ScanLine, ScanText, Search, ShieldCheck, SquareDashedMousePointer, Trash2, Undo2, X, ZoomIn, ZoomOut} from 'lucide-react'
import {Locale,useStrings,translator,languages} from './i18n.jsx'
import {ocrList,languageName} from './multilingual.mjs'
import {readFile,exportDoc,exportZip,exportZipStream,extensions,uploadExtensions,expandArchive,MAX_BATCH_FILES,refresh} from './document.mjs'
import {pageRects} from './visual.mjs'
import {cancelWork,disposeWorker} from './bridge.mjs'
import mark from '../build/angerona-ui.png'
const demo=[
 '数字化服务合作备忘录','合同编号：AN-2026-013','',
 '甲方：上海远杉网络科技有限公司（以下简称“远杉”）','乙方：杭州青鹿信息技术有限公司','项目名称：山岚二期','',
 '一、服务安排','双方就平台建设与运维服务达成以下合作意向。由王晓宁负责项目交付，李亦凡负责验收。','服务期限：2026年5月20日至2027年5月19日。','',
 '二、费用与结算','合同总价为人民币 126,800.00 元（大写：壹拾贰万陆仟捌佰元整）。','付款条件：签约后 15 个工作日内支付 30%，验收后支付尾款。','开户行：中国建设银行杭州文一支行','银行账号：6222021100112233445','',
 '三、联系人与交付','联系人：王晓宁   联系电话：13812345678','联系地址：浙江省杭州市西湖区文一路15号','电子邮箱：sample@example.test','API Key: sk-proj-AngeronaExample0123456789','',
 '本文件为演示文本，所有信息均为虚构。'
].join('\n')
const demoEN=[
 'Services agreement','Contract ID: AN-2026-013','',
 'Party A: Juniper Spire Ltd.','Party B: Cedar Orbit Inc.','Project: Cloudbridge','',
 '1. Scope of work','The parties will provide technical support for a shared document service.',
 'Start date: 2026-05-20','End date: 2027-05-19','',
 '2. Fees and payment','Contract value: USD 126,800.00','The first payment is 30% of the agreed total.','',
 '3. Contact details','Contact: Olivia Bennett','Phone: +1 202 555 0172','Email: olivia@example.test',
 'API key: sk-proj-AngeronaExample0123456789','','All names and details in this example are fictional.'
].join('\n')
const humanSize=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB'
function FileIcon({name}){
 const ext=name.split('.').at(-1).toLowerCase()
 const [Icon,tint]=({docx:[FileText,'blue'],pptx:[Presentation,'orange'],xlsx:[FileSpreadsheet,'green'],csv:[FileSpreadsheet,'green'],pdf:[FileText,'red'],txt:[FileText,'gray'],md:[FileText,'gray']})[ext]||[FileImage,'purple']
 return <span className={'fileIcon '+tint}><Icon size={21}/></span>
}
function CheckBox({checked,partial,onChange,label}){
 return <input type="checkbox" aria-label={label} checked={checked} ref={n=>{if(n)n.indeterminate=!!partial}} onChange={e=>onChange(e.target.checked)}/>
}
function Header({onHelp,language,changeLanguage,ocr,setOCR}){
 const t=useStrings()
 const options=useMemo(()=>ocrList(language),[language])

 return <div className="top"><div className="brand"><img src={mark} alt=""/><strong>{t("brand")}</strong><span className="divider"/><span>{t('tagline')}</span></div>
 <div className="topRight">
 <label className="selectControl ocrSelect" title={t('ocrHint')}><ScanText size={15}/><span>{t('ocr')}</span>
 <select id="ocr" aria-label={t('ocr')} value={ocr} onChange={e=>setOCR(e.target.value)}>
 <option value="auto">{t('auto')}</option><option value="quick">{t('fast')}</option>
 {['models','script'].map(kind=><optgroup key={kind} label={t(kind)}>{options[kind].map(([v,label])=><option value={v} key={v}>{label}</option>)}</optgroup>)}
 </select></label>
 <label className="selectControl"><Languages size={16}/><select id="language" aria-label={t('language')} value={language} onChange={e=>changeLanguage(e.target.value)}>
 <option value="en">English</option><option value="zh-CN">简体中文</option><option value="zh-TW">繁體中文</option></select></label><span className="offline"><ShieldCheck size={16}/>{t('offline')}</span><button className="plain" onClick={onHelp}><CircleHelp size={17}/>{t('help')}</button></div></div>
}
function Welcome({pick,add,paste}){
 const t=useStrings()
 const language=React.useContext(Locale)
 return <main className="welcome"><div className="intro"><div className="lead"><span className="eyebrow"><span/> {t('workspace')}</span>
 <h1>{t('headline')}</h1>
 <p>{t('intro')}</p></div>
 <section className="drop" onClick={pick} onKeyDown={e=>{if(e.key==='Enter')pick()}} role="button" tabIndex={0} aria-label={t('selectLocal')}>
 <div className="stack"><div className="card back"><span/><span/><span/></div><div className="card middle"><span/><span/><span/></div><div className="card front"><i/><b/><i/><i/><b/><div className="badge"><LockKeyhole size={21}/></div></div></div>
 <h2>{t('drop')}</h2><p>{t('dropHint')}</p>
 <button className="primary choose" tabIndex={-1}><FilePlus2 size={19}/>{t('choose')}</button>
 <div className="support"><span><FileText/>Word</span><span><FileSpreadsheet/>Excel</span><span><Presentation/>PPT</span><span><ScanText/>{t('pdfScans')}</span><span><Image/>{t('images')}</span><span><FileSymbol/>{t('text')}</span></div>
 </section>
 <div className="actions"><button onClick={()=>add([new File([language==='en'?demoEN:demo],t('exampleFile'))])}><BookOpen/>{t('demo')}<ArrowRight size={14}/></button><span className="divider"/><button onClick={paste}><ClipboardPaste/>{t('pasteText')}</button></div>
 <div className="notes"><div><div className="glyph"><ScanLine/></div><div><b>{t('scanFeature')}</b><p>{t('scanNote')}</p></div></div><div><div className="glyph"><CloudOff/></div><div><b>{t('privateFeature')}</b><p>{t('privateNote')}</p></div></div></div>
 </div></main>
}
function Sidebar({items,selected,select,remove,reset,pick,paste,onZip,zipping}){
 const t=useStrings()
 const ready=items.filter(i=>i.doc).length
 return <aside className="sidebar"><div className="addBox"><button className="primary" onClick={pick}><Plus/>{t('addFiles')}</button><button className="iconBtn" title={t('pasteText')} onClick={paste}><ClipboardPaste/></button></div>
 <div className="rowHeader"><b>{t('fileList')} · {items.length}</b><button className="subtle" onClick={reset} title={t('clearHint')}>{t('clear')}</button></div>
 <div className="queue">{items.map(i=><div key={i.id} className={'queueItem '+(i.id===selected?'on':'')} role="button" tabIndex={0} onClick={()=>select(i.id)} onKeyDown={e=>e.key==='Enter'&&select(i.id)}>
 <FileIcon name={i.file.name}/><div><div className="filename" title={i.file.archivePath||i.file.name}>{i.file.archivePath||i.file.name}</div><small>{i.doc?<><CheckCircle2 size={12}/>{t('selected',i.doc.total)}</>:i.error?<span className="danger">{t('readFail')}</span>:<><LoaderCircle className="spin" size={12}/>{t(i.status)}</>}</small></div>
 <button className="remove" title={t('removeThis')} onClick={e=>{e.stopPropagation();remove(i.id)}}><X size={14}/></button></div>)}</div>
 <div className="sideBottom">{items.length>1&&<button className="secondary" disabled={!ready||zipping||items.some(i=>!i.doc&&!i.error)} onClick={onZip}><Files/>{t('batch')} · {ready}</button>}
 <p><LockKeyhole size={13}/>{t('clearOnQuit')}</p></div>
 </aside>
}
function OriginalText({b,after,options,focus,active}){
 const t=useStrings()
 const parts=[];let i=0
 for(const h of b.hits){
   parts.push(b.text.slice(i,h.a))
   const masked=!options.ignored.has(h.id)
   const str=after&&masked?(b.spanMap?b.spanMap.get(h.id):b.spans.find(s=>s.id===h.id)?.replacement):h.value
   parts.push(<mark data-hit={h.id} key={h.id} className={(masked?(after?'replaced':'highlight'):'kept')+(active===h.id?' focused':'')} title={t(h.k)+' · '+t(h.via)} onClick={()=>focus(h)}>{str}</mark>)
   i=h.b
 }
 parts.push(b.text.slice(i))
 return parts
}
function DocumentText({doc,after,active,focus,page,setPage,onSelectText,revision}){
 const t=useStrings()
 const blocks=useMemo(()=>doc.blocks.filter(b=>b.page==null),[doc])
 const pageCount=Math.ceil(blocks.length/160)
 const start=page*160
 return <div className="textscroll" key={page}><div className="paper" onMouseUp={()=>{if(!after)onSelectText(window.getSelection()?.toString()||'')}}>
 {blocks.slice(start,start+160).map((b,i)=>{
  const heading=/^(?:\d+\. |[一二三四五六七八九十]+、|第[一二三四五六七八九十\d]+[章节条])/.test(b.text)&&b.text.length<36
  return <React.Fragment key={i}>{doc.kind!=='text'&&(i===0||b.section!==blocks[start+i-1]?.section)&&<div className="sectionName">{t(b.section)}</div>}
  <div className={'line '+(b.ref?'cellLine':heading?'heading':(i===0&&!page&&!b.hits.length&&b.text.length<34&&!!b.text.trim()?'docTitle':''))}>
  {b.ref&&<span className="ref">{t(b.ref)}</span>}<span dir="auto"><OriginalText {...{b,after,options:doc.options,focus,active}}/></span>
  </div></React.Fragment>
 })}
 {pageCount>1&&<div className="pagination"><button disabled={page===0} onClick={()=>setPage(page-1)}>{t('prevPage')}</button>{page+1} / {pageCount}<button disabled={page+1>=pageCount} onClick={()=>setPage(page+1)}>{t('nextPage')}</button></div>}
 </div></div>
}
function PageImage({doc,index,after,active,focus,changed,zoom}){
 const pg=doc.pages[index],ref=useRef(),[drag,setDrag]=useState(null)
 const [src,setSrc]=useState('')
 useEffect(()=>{const url=URL.createObjectURL(pg.blob);setSrc(url);return()=>URL.revokeObjectURL(url)},[pg])
 const xy=e=>{const r=ref.current.getBoundingClientRect();return [Math.max(0,Math.min(pg.width,(e.clientX-r.left)*pg.width/r.width)),Math.max(0,Math.min(pg.height,(e.clientY-r.top)*pg.height/r.height))]}
 const rect=({x0,y0,x1,y1})=>({x:Math.floor(Math.min(x0,x1)),y:Math.floor(Math.min(y0,y1)),w:Math.ceil(Math.abs(x0-x1)),h:Math.ceil(Math.abs(y0-y1))})
 const style=r=>({left:r.x/pg.width*100+'%',top:r.y/pg.height*100+'%',width:r.w/pg.width*100+'%',height:r.h/pg.height*100+'%'})
 const start=e=>{
   if(e.button!==0)return
   e.preventDefault();const [x,y]=xy(e)
   setDrag({x0:x,y0:y,x1:x,y1:y,id:e.target.dataset.hit});ref.current.setPointerCapture(e.pointerId)
 }
 const end=e=>{
   if(!drag)return
   let [x1,y1]=xy(e)
   const box=rect({...drag,x1,y1})
   if(box.w<3||box.h<3){
    const h=doc.hits.find(h=>h.id===drag.id)
    if(h)focus(h)
   }else{
    pg.manual.push({...box,id:crypto.randomUUID(),k:'manual'})
    changed()
   }
   setDrag(null)
 }
 const rects=pageRects(doc,index,doc.options,!after)
 return <div className="imageScroll" key={index}><div className="imagePaper" style={{width:zoom+'%',aspectRatio:pg.width+'/'+pg.height}} ref={ref} onPointerDown={start} onPointerMove={e=>{if(drag){let [x1,y1]=xy(e);setDrag({...drag,x1,y1})}}} onPointerUp={end} onPointerCancel={()=>setDrag(null)}>
 {src&&<img src={src} draggable={false}/>}
 {rects.map((r,i)=><div key={i} data-hit={r.id} style={style(r)} className={'box '+(after?'opaque':doc.options.ignored.has(r.id)?'skipped':'marked')+(active===r.id?' selectedBox':'')}/>)}
 {drag&&<div className="box drawing" style={style(rect(drag))}/>}
 </div></div>
}
function Inspector({doc,after,active,focus,changed,custom,setCustom,save,saving,openHelp}){
 const t=useStrings()
 const [expanded,setExpanded]=useState(''), [q,setQ]=useState(''),[limit,setLimit]=useState(120)
 const manual=doc.options.custom
 const groups=new Map()
 const relevant=doc.hits.filter(h=>!q||[h.value,t(h.k),t(h.where)].join(' ').toLowerCase().includes(q.toLowerCase()))
 for(const h of relevant){
   if(!groups.has(h.k))groups.set(h.k,[])
   groups.get(h.k).push(h)
 }
 const rowClick=h=>{setExpanded(h.k);focus(h)}
 useEffect(()=>{
  const h=doc.hits.find(h=>h.id===active)
  if(!h)return
  setExpanded(h.k)
  if(q&&!relevant.includes(h))setQ('')
  setLimit(Math.max(120,doc.hits.filter(x=>x.k===h.k).indexOf(h)+10))
  requestAnimationFrame(()=>document.querySelector('[data-row="'+active+'"]')?.scrollIntoView({block:'nearest'}))
 },[active])
 function choose(hits,on){for(const h of hits)on?doc.options.ignored.delete(h.id):doc.options.ignored.add(h.id);changed()}
 function add(){
  const words=custom.split(/\n/).map(v=>v.trim()).filter(v=>v&&!manual.includes(v))
  if(!words.length)return
  manual.push(...new Set(words));setCustom('');setQ('');setExpanded('custom');changed()
 }
 return <aside className="inspector">
 <div className="inspectHead"><div><h3>{t('matches')}</h3><span>{t('pickCount',doc.total,doc.hits.length)}</span></div>
 <label className="search"><Search size={15}/><input value={q} onChange={e=>{setQ(e.target.value);setLimit(120)}} placeholder={t('search')}/>{q&&<button onClick={()=>setQ('')}><X size={14}/></button>}</label>
 <div className="rowHeader"><label><CheckBox checked={!!relevant.length&&relevant.every(h=>!doc.options.ignored.has(h.id))} partial={relevant.some(h=>doc.options.ignored.has(h.id))&&relevant.some(h=>!doc.options.ignored.has(h.id))} onChange={v=>choose(relevant,v)} label={t('all')}/>{t(q?'selectFiltered':'all')}</label><span>{t('expand')}</span></div>
 </div>
 <div className="results">
 {!groups.size&&<div className="emptyResult"><ScanText size={26}/><p>{q?t('noResults'):t('noneFound')}</p><small>{t('reviewOriginal')}</small></div>}
 {[...groups.entries()].sort(([a],[b])=>Number(['manual','custom'].includes(b))-Number(['manual','custom'].includes(a))).map(([k,hits])=>{
  const count=hits.filter(h=>!doc.options.ignored.has(h.id)).length
  return <div className="result" key={k}><div className="resultHead">
  <CheckBox checked={count===hits.length} partial={count>0&&count<hits.length} onChange={v=>choose(hits,v)} label={t(k)}/>
  <button onClick={()=>{setExpanded(expanded===k?'':k);setLimit(120)}}><span>{t(k)}</span><span className="count">{count===hits.length?count:count+'/'+hits.length}</span>{expanded===k?<ChevronDown size={15}/>:<ChevronRight size={15}/>}</button>
  </div>{expanded===k&&<div className="matches">{hits.slice(0,limit).map((h,idx)=><div key={h.id} data-row={h.id} className={'match '+(active===h.id?'current':'')}>
   <CheckBox checked={!doc.options.ignored.has(h.id)} onChange={v=>choose([h],v)} label={t('pick',t(h.where))}/>
   <button onClick={()=>rowClick(h)}><span>{after&&!doc.options.ignored.has(h.id)&&!h.rect?t(h.k)+' '+h.number:h.rect?t(h.k)+' '+(idx+1):h.value}</span><small>{t(h.where)} · {t(h.via)}</small></button>
   {k==='manual'&&<button className="tiny" title={t('dropMask')} onClick={()=>{doc.pages[h.page].manual=doc.pages[h.page].manual.filter(r=>r.id!==h.id);changed()}}><X size={14}/></button>}
  </div>)}{hits.length>limit&&<button className="more" onClick={()=>setLimit(limit+120)}>{t('more')}</button>}</div>}</div>
 })}
 </div>
 <div className="custom"><b>{t('terms')}</b><small>{t('thisFile')}</small>
 <div><textarea rows="1" value={custom} placeholder={t('termHint')} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();add()}}} onChange={e=>setCustom(e.target.value)}/><button className="iconBtn" title={t('addTerm')} disabled={!custom.trim()} onClick={add}><Plus/></button></div>
 {!!manual.length&&<div className="tags">{manual.map((s,i)=>{const ok=doc.hits.some(h=>h.k==='custom'&&h.value===s);return <button key={s} className={!ok?'missing':''} onClick={()=>{manual.splice(i,1);changed()}}><span>{after?t('term',i+1):s}{!ok?' · '+t('unmatched'):''}</span><X size={12}/></button>})}</div>}
 </div>
 <div className="export">{doc.total===0&&<p className="noRedaction">{t('emptyExport')}</p>}<button className="primary" onClick={save} disabled={saving}>{saving?<LoaderCircle className="spin"/>:<Download/>}{t('export')} <small>{doc.ext.toUpperCase()}</small></button>
 <button className="warning" onClick={openHelp}><Info size={13}/>{t('check')}</button>
 </div>
 </aside>
}
function Review({doc,changed,save,saving,openHelp}){
 const t=useStrings()
 const [after,setAfter]=useState(false),[index,setIndex]=useState(doc.kind==='visual'?0:-1),[active,setActive]=useState(''),[custom,setCustom]=useState(''),[zoom,setZoom]=useState(100),[textPage,setTextPage]=useState(0)
 const pg=doc.pages[index]
 function focus(h){
   setActive(h.id)
   if(h.page!=null)setIndex(h.page)
   else {setIndex(-1);setTextPage(Math.floor(doc.blocks.slice(0,h.block).filter(b=>b.page==null).length/160))}
   requestAnimationFrame(()=>document.querySelector('[data-hit="'+h.id+'"]')?.scrollIntoView({block:'center',inline:'nearest'}))
 }
 return <><main className="work">
 <div className="toolbar">
 <div className="toggle"><button className={!after?'chosen':''} onClick={()=>setAfter(false)}><Eye size={15}/>{t('original')}</button><button className={after?'chosen':''} onClick={()=>setAfter(true)}><EyeOff size={15}/>{t('preview')}</button></div>
 {doc.pages.length>0&&<div className="pager"><button title={t('prevPage')} disabled={index<=(doc.kind==='visual'?0:-1)} onClick={()=>setIndex(index-1)}><ChevronLeft/></button>
 <select value={index} onChange={e=>{setIndex(+e.target.value);setActive('')}} aria-label={t('selectPage')}>
 {doc.kind!=='visual'&&<option value="-1">{t('bodyTable')}</option>}
 {doc.pages.map((p,i)=><option value={i} key={i}>{t(p.label)} / {doc.pages.length}</option>)}</select>
 <button title={t('nextPage')} disabled={index>=doc.pages.length-1} onClick={()=>setIndex(index+1)}><ChevronRight/></button></div>}
 {pg?<div className="zoom"><button title={t('zoomOut')} disabled={zoom<=50} onClick={()=>setZoom(zoom-25)}><Minus size={16}/></button><button title={t('fit')} onClick={()=>setZoom(100)}>{zoom}%</button><button disabled={zoom>=300} title={t('zoomIn')} onClick={()=>setZoom(zoom+25)}><Plus size={16}/></button></div>:<select className="style" value={doc.options.style} onChange={e=>{doc.options.style=e.target.value;changed()}} aria-label={t('replaceStyle')}><option value="tag">{t('labels')}</option><option value="black">{t('blocks')}</option></select>}
 </div>
 <div className="hint">{pg?<><SquareDashedMousePointer size={15}/><span>{t('dragToMask')}</span>{pg.scan&&<label><CheckBox label={t('fullOCR')} checked={doc.options.full} onChange={v=>{doc.options.full=v;changed()}}/>{t('fullOCR')}</label>}<button className="plain" onClick={()=>{pg.manual.push({id:crypto.randomUUID(),x:0,y:0,w:pg.width,h:pg.height,k:'manual'});changed()}}>{t('coverPage')}</button><button className="plain" disabled={!pg.manual.length} title={t('undoMask')} onClick={()=>{pg.manual.pop();changed()}}><Undo2 size={14}/>{t('undo')}</button></>:<><MousePointer2 size={14}/><span>{doc.kind==='office'?t('officeHint'):t('textHint')}</span>{!!doc.pages.length&&<button className="plain strong" onClick={()=>setIndex(0)}>{t('seeImages',doc.pages.length)}<ArrowRight size={14}/></button>}</>}</div>
 {(pg?.issues.length>0||doc.warnings.size>0)&&<div className="caution"><AlertCircle size={15}/><span>{[...(pg?.issues||[]),...doc.warnings].map(w=>t(w)).join(' · ')}</span></div>}
 {pg?<PageImage {...{doc,index,after,active,focus,changed,zoom}} key={index}/>:<DocumentText {...{doc,after,focus,active,page:textPage,setPage:setTextPage,onSelectText:t=>{if(t.trim()&&t.length<600)setCustom(t.trim())}}}/>}
 <div className="bottomInfo"><FileCheck2 size={14}/><span>{doc.kind==='visual'?(doc.ext==='pdf'?t('pdfHint'):t('pngHint')):doc.kind==='office'?t('cleanOffice'):t('utf8')}</span></div>
 </main>
 <Inspector {...{doc,after,active,focus,changed,custom,setCustom,save,saving,openHelp}}/></>
}
function Modal({mode,close,add}){
 const t=useStrings()
 const [value,setValue]=useState('')
 useEffect(()=>{const onKey=e=>{if(e.key==='Escape')close()};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[])
 return <div className="modalbg" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><section className="modal" role="dialog"><header><h2>{mode==='paste'?t('pasteText'):t('help')}</h2><button onClick={close} aria-label={t('close')}><X/></button></header>
 {mode==='paste'?<><textarea autoFocus className="pasted" placeholder={t('pasteHint')} value={value} onChange={e=>setValue(e.target.value)}/><button className="primary" disabled={!value.trim()} onClick={()=>{close();add([new File([value],t('pasted'))])}}>{t('start')}</button></>:<div className="help">
 {['1','2','3','4'].map(n=><React.Fragment key={n}><h4>{t('step'+n)}</h4><p>{t('guide'+n)}</p>{n==='1'&&<p>{t('ocrInfo')}</p>}</React.Fragment>)}
 <p>{t('guide5')}</p><h4>{t('privacy')}</h4><p>{t('privacyNote')}</p>
 <div className="about"><img src={mark} alt=""/><div><b>{t('brand')} 1.2.1</b><p>{t('myth')}</p></div></div></div>}
 </section></div>
}
function App(){
 const [language,setLanguage]=useState(languages.includes(window.angerona.language)?window.angerona.language:'en')
 const [ocr,setOCR]=useState('auto')
 const t=translator(language)
 useEffect(()=>{document.documentElement.lang=language;document.title=t('title')},[language])
 async function changeLanguage(code){
  setLanguage(code);setToast('')
  if(!await window.angerona.setLanguage(code))notify(translator(code)('langError'))
 }

 const [items,setItems]=useState([]), [selected,select]=useState(null),[modal,setModal]=useState(''),[toast,setToast]=useState(''),[drag,setDrag]=useState(false),[saving,setSaving]=useState(false),[collapsed,collapse]=useState(false)
 const input=useRef(),queue=useRef([]),busy=useRef(false),timer=useRef(),counter=useRef(0)
 const current=items.find(i=>i.id===selected)||items[0]
 function update(){setItems([...queue.current])}
 function notify(text){setToast(text);clearTimeout(timer.current);timer.current=setTimeout(()=>setToast(''),4300)}
 async function pump(){
  if(busy.current)return
  busy.current=true
  try{
   while(true){
     const item=queue.current.find(i=>!i.doc&&!i.error)
     if(!item)break
     try{item.doc=await readFile(item.file,s=>{if(!queue.current.includes(item))throw Error('已取消');item.status=s;update()},item.ocr)}
     catch(e){item.error=/[\u3400-\u9fff]/.test(e.message)?e.message:'fallback'}
     update()
   }
  }finally{busy.current=false}
 }
 async function add(files){
  setToast('')
  const rawList=Array.from(files)
  if(!rawList.length)return
  const expanded=[];let skippedArchive=0,truncated=false
  const cap=Math.max(0,MAX_BATCH_FILES-queue.current.length)
  if(!cap){notify(t('batchLimit',MAX_BATCH_FILES));return}
  for(const file of rawList){
   if(expanded.length>=cap){truncated=true;break}
   if(file.name.toLowerCase().endsWith('.zip')){
    try{
     const res=await expandArchive(file,extensions,cap-expanded.length)
     expanded.push(...res.files);skippedArchive+=res.skipped
    }catch(e){
     expanded.push({__archiveError:e.message||'压缩包读取失败',file})
    }
   }else expanded.push(file)
  }
  if(!expanded.length){notify(t('archiveEmpty'));return}
  const batch=expanded.slice(0,cap).map(item=>item.__archiveError?{id:++counter.current,file:item.file,ocr,status:'waiting',error:item.__archiveError}:{id:++counter.current,file:item,ocr,status:'waiting'})
  queue.current.push(...batch);select(batch[0].id);update();collapse(false)
  if(truncated)notify(t('batchLimit',MAX_BATCH_FILES))
  else if(skippedArchive>0)notify(t('archiveSkipped',skippedArchive))
  pump()
 }
 function reset(){queue.current=[];disposeWorker();update();select(null);setToast('')}
 function remove(id){
  if(busy.current&&queue.current.find(i=>!i.doc&&!i.error)?.id===id)cancelWork()
  queue.current=queue.current.filter(i=>i.id!==id)
  if(!queue.current.length)cancelWork()
  update()
 }
 function pick(){input.current.click()}
 async function save(all=false){
  if(saving)return
  const docs=all?items.flatMap(i=>i.doc?[i.doc]:[]):[current.doc]
  const date=new Date()
  setSaving(true)
  try{
   const name=({en:'Redacted_', 'zh-CN':'脱敏_', 'zh-TW':'已遮蔽_'})[language]+[date.getFullYear(),date.getMonth()+1,date.getDate()].map(v=>String(v).padStart(2,'0')).join('')+'_'+[date.getHours(),date.getMinutes(),date.getSeconds()].map(v=>String(v).padStart(2,'0')).join('')+'.'+(all?'zip':docs[0].ext)
   let result
   if(all&&typeof window.angerona.saveBegin==='function'){
    const start=await window.angerona.saveBegin(name)
    if(start.status!=='ok')result=start.status
    else{
     try{
      await exportZipStream(docs,chunk=>window.angerona.saveChunk(start.token,chunk))
      result=await window.angerona.saveEnd(start.token,true)
     }catch(err){await window.angerona.saveEnd(start.token,false);throw err}
    }
   }else{
    const data=all?await exportZip(docs):await exportDoc(docs[0])
    if(data.length>16*1024*1024&&typeof window.angerona.saveBegin==='function'){
     const start=await window.angerona.saveBegin(name)
     if(start.status!=='ok')result=start.status
     else{
      try{
       const step=4*1024*1024
       for(let off=0;off<data.length;off+=step){
        if(!await window.angerona.saveChunk(start.token,data.subarray(off,Math.min(data.length,off+step))))throw Error('写入失败')
       }
       result=await window.angerona.saveEnd(start.token,true)
      }catch(err){await window.angerona.saveEnd(start.token,false);throw err}
     }
    }else result=await window.angerona.save(name,data)
   }
   if(result==='ok')notify((docs.length===1?t('savedOne'):t('saved',docs.length))+(all&&docs.length<items.length?' · '+t('skipped',items.length-docs.length):''))
   else if(result==='exists')notify(t('protect'))
   else if(result!=='cancel')notify(t('saveError'))
  }catch{notify(t('createError'))}
  finally{setSaving(false)}
 }
 const paste=()=>setModal('paste'),openHelp=()=>setModal('help')
 return <Locale.Provider value={language}><div className="app" onDragOver={e=>{e.preventDefault();if(e.dataTransfer.types.includes('Files'))setDrag(true)}} onDragLeave={e=>{if(!e.relatedTarget)setDrag(false)}} onDrop={e=>{e.preventDefault();setDrag(false);add(e.dataTransfer.files)}}>
 <Header onHelp={openHelp} {...{language,changeLanguage,ocr,setOCR}}/>
 <input ref={input} type="file" multiple hidden accept={uploadExtensions.map(s=>'.'+s).join(',')} onChange={e=>{add(e.target.files);e.target.value=''}}/>
 {!current?<Welcome {...{pick,add,paste}}/>:<div className="body">
 {!collapsed&&<Sidebar {...{items,selected:current.id,select,remove,reset,pick,paste,onZip:()=>save(true),zipping:saving}}/>}
 <div className="editor"><div className="filenameBar"><button className="iconBtn" title={collapsed?t('expandFiles'):t('collapseFiles')} onClick={()=>collapse(!collapsed)}>{collapsed?<PanelLeftOpen/>:<PanelLeftClose/>}</button><span className="divider"/><b>{current.file.archivePath||current.file.name}</b><small>{humanSize(current.file.size)}</small>
 {current.doc&&<small className="langMeta" title={t('langSource')}>{t('langSource')} · {languageName(current.doc.language,language)||t('unknown')}</small>}
 {current.doc&&<span className="ready"><CheckCircle2 size={14}/>{t('ready')}</span>}</div>
 <div className="split">{current.doc?<Review key={current.id} {...{doc:current.doc,changed:()=>{refresh(current.doc);update()},save:()=>save(),saving,openHelp}}/>:<div className="loading">
 {current.error?<AlertCircle className="danger" size={35}/>:<LoaderCircle className="spin" size={36}/>}<h3>{current.error?t('cannotOpen'):t(current.status)}</h3><p>{t(current.error)||t('loading')}</p>
 <button className="secondary" onClick={()=>remove(current.id)}>{current.error?t('remove'):t('cancel')}</button></div>}</div></div></div>}
 {modal&&<Modal mode={modal} close={()=>setModal('')} add={add}/>}
 {toast&&<div role="status" className="toast"><Info size={17}/>{toast}<button onClick={()=>setToast('')}><X size={16}/></button></div>}
 {drag&&<div className="drag"><FolderInput size={50}/>{t('release')}</div>}
 </div></Locale.Provider>
}
createRoot(document.getElementById('root')).render(<App/>)
