import {_electron as electron} from 'playwright-core'
import {build} from 'esbuild'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const cases=[
 ['eng','Name: Alice Brown','Alice Brown','Amount: USD 42000.50'],
 ['fra','Nom : Camille Dupont','Camille Dupont','Montant : 42 000,50 €'],
 ['deu','Name: Max Mustermann','Max Mustermann','Betrag: 42.000,50 EUR'],
 ['spa','Nombre: Julia Flores','Julia Flores','Importe: 42000,50 €'],
 ['por','Nome: Matheus Souza','Matheus Souza','Preço: R$ 42000'],
 ['ita','Nome: Valerio Bianchi','Valerio Bianchi','Importo: 42000 EUR'],
 ['rus','Имя: Анна Петрова','Анна Петрова','Сумма: 42000 руб.'],
 ['ukr','ПІБ: Андрій Коваленко','Андрій Коваленко','Сума: 42000 грн'],
 ['ell','Όνομα: Μαρία Παππά','Μαρία Παππά','Ποσό: 42000 €'],
 ['tur','Ad Soyad: Merve Yıldız','Merve Yıldız','Tutar: 42000 TRY'],
 ['ara','الاسم: ليلى منصور','ليلى منصور','المبلغ: ٤٢٠٠٠ ريال'],
 ['heb','שם: יעל כהן','יעל כהן','סכום: 42000 ₪'],
 ['fas','نام: سارا احمدی','سارا احمدی','مبلغ: ۴۲۰۰۰ تومان'],
 ['hin','नाम: आरव कुमार','आरव कुमार','राशि: ४२००० रुपये'],
 ['ben','নাম: রাহুল দাস','রাহুল দাস','মূল্য: ৪২০০০ ৳'],
 ['tam','பெயர்: குமார்','குமார்','தொகை: 42000 INR'],
 ['tha','ชื่อ: สมชาย ใจดี','สมชาย ใจดี','จำนวนเงิน: ๔๒๐๐๐ บาท'],
 ['vie','Họ và tên: Nguyễn Văn An','Nguyễn Văn An','Số tiền: 42000 đồng'],
 ['swa','Jina: Amani Juma','Amani Juma','Kiasi: 42000 USD'],
 ['ind','Nama: Rani Putri','Rani Putri','Jumlah: 42000 IDR'],
 ['jpn','氏名：山田太郎','山田太郎','金額：42000円'],
 ['kor','이름: 김민수','김민수','금액: 42000원'],
 ['chi_sim','姓名：李明辉','李明辉','金额：42000元'],
 ['chi_tra','聯絡人：陳怡君','陳怡君','金額：42000元']
]
const application=await electron.launch({args:['.'],env:{...process.env,ANGERONA_TEST:'1'}})
const auto=process.env.AUTO_OCR==='1'
const root='.build/lang'
fs.mkdirSync(root,{recursive:true})
const issues=[]
try{
 await build({entryPoints:['src/document.mjs'],outfile:'app/testlang.js',bundle:true,format:'esm',platform:'browser',target:'chrome136'})
 const page=await application.firstWindow()
 page.on('console',msg=>{if(msg.type()==='error'&&!msg.text().includes('Warning.'))console.log('error',msg.text().slice(0,280))})
 page.on('request',r=>{if(/^https?:/.test(r.url()))issues.push('network')})
 await page.locator('#language').selectOption('en')
 const apps=await page.evaluate(()=>document.querySelectorAll('#ocr option').length)
 assert.equal(apps,163)
 for(const [code,person,name,money] of cases){
   const result=await page.evaluate(async({person,name,money})=>{
    const {readFile,exportDoc}=await import('./testlang.js')
    const raw=[person,money,'sample@example.test','+44 20 7946 0999','API_KEY=exampleFake12345678'].join('\n')
    const doc=await readFile(new File([raw],'test.txt'))
    const s=new TextDecoder().decode(await exportDoc(doc))
    return {s,errors:[name,'42000','٤٢٠٠٠','४२०००','۴۲۰۰۰','৪২০০০','๔๒๐๐๐','42 000','42.000','example.test','7946','exampleFake12345678'].filter(v=>s.includes(v)),warning:[...doc.warnings]}
   },{person,name,money})
   if(result.errors.length||result.warning.some(w=>w.includes('本地实体')))issues.push([code,result])
   console.log('TEXT',code,JSON.stringify(result.s),result.errors.length)
 }
 const model=await page.evaluate(async()=>{
   const {readFile}=await import('./testlang.js')
   const d=await readFile(new File(['Laura Davies works at Exampleware Limited in London.\nMarie Dupont habite à Paris.\nИван Петров живёт в Москве.'],'names.txt'))
   return [d.blocks.map(b=>b.output),d.hits.map(h=>h.via),[...d.warnings]]
 })
 console.log('Free text',model)
 if(!model[1].includes('多语言模型'))issues.push('model')
 for(const [code,person,name,money] of cases.filter(([c])=>['eng','fra','deu','spa','rus','ara','hin','jpn','kor','chi_sim','ell','tha'].includes(c))){
   const result=await page.evaluate(async({code,person,money,name})=>{
    const {readFile,exportDoc}=await import('./testlang.js')
    const canvas=document.createElement('canvas');canvas.width=1420;canvas.height=480
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#fff';ctx.fillRect(0,0,1420,480)
    ctx.font='52px sans-serif';ctx.fillStyle='#111'
    if(code==='ara'){ctx.direction='rtl';ctx.textAlign='right'}
    const x=code==='ara'?1330:72
    const rows=[person,money,'sample@example.test','+44 20 7946 0999']
    rows.forEach((v,i)=>ctx.fillText(v,x,92+104*i))
    const data=await new Promise(r=>canvas.toBlob(r))
    const doc=await readFile(new File([data],'sample.png'),()=>{},code)
    const out=await exportDoc(doc)
    const img=await createImageBitmap(new Blob([out]))
    ctx.drawImage(img,0,0)
    const masked=rows.map((_,i)=>{const px=ctx.getImageData(0,72+104*i,canvas.width,1).data;let n=0;for(let x=0;x<px.length;x+=4)if(px[x]===22&&px[x+1]===25&&px[x+2]===28)n++;return n>60})
    return {read:doc.blocks.map(b=>b.text),count:doc.total,masked,warnings:[...doc.warnings],issues:doc.pages[0].issues}
   },{code:auto?'auto':code,person,money,name})
   console.log('OCR',code,JSON.stringify(result))
   if(!result.count||!result.read.length||!result.masked.every(Boolean))issues.push([code,'incomplete coverage',result.masked])
 }
 console.log('Issues',JSON.stringify(issues))
 assert.deepEqual(issues,[])
}finally{await application.close();fs.rmSync('app/testlang.js',{force:true})}
