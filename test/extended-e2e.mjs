import {_electron as electron} from 'playwright-core'
import {build} from 'esbuild'
import {zipSync,strToU8} from 'fflate'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const tmp=path.resolve('.build/ext-e2e')
fs.rmSync(tmp,{recursive:true,force:true});fs.mkdirSync(tmp,{recursive:true})
// 1. Build multi-file + nested ZIP archive
const innerZip=zipSync({'nested-contract.txt':strToU8('甲方：字节跳动\n负责人：阿依古丽·吐尔逊\n电话：13911112222')})
const outerZip=zipSync({
 'doc1.txt':strToU8('客户：星海优选\n由仝卓负责交付，邝明签字，华为技术提供支持。'),
 'sub/deep.zip':innerZip,
 '__MACOSX/._junk.txt':strToU8('ignore')
})
const zipPath=path.join(tmp,'bundle.zip')
fs.writeFileSync(zipPath,outerZip)
// 2. Build 100KB ASCII + GB18030 Chinese file
const gbPath=path.join(tmp,'late-gb18030.txt')
const gbChinese=Buffer.from([0xC1,0xAA,0xCF,0xB5,0xC8,0xCB,0xA3,0xBA,0xD5,0xC5,0xC8,0xFD,0x0A,0xB5,0xE7,0xBB,0xB0,0xA3,0xBA]) // 联系人：张三\n电话：
fs.writeFileSync(gbPath,Buffer.concat([Buffer.from('Log line ok.\n'.repeat(8500)),gbChinese,Buffer.from('13812345678\n')]))

await build({entryPoints:['src/document.mjs'],outfile:'app/testext.js',bundle:true,format:'esm',platform:'browser',target:'chrome136'})
const application=await electron.launch({args:['.'],env:{...process.env,ANGERONA_TEST:'1'}})
try{
 const page=await application.firstWindow()
 await page.locator('.welcome').waitFor()
 // Test A: 100KB ASCII + GB18030 + upgraded bert4ner & company.onnx via testext.js
 const gbRes=await page.evaluate(async b64=>{
  const {readFile,exportDoc}=await import('./testext.js')
  const doc=await readFile(new File([Uint8Array.fromBase64(b64)],'late-gb18030.txt'))
  const out=new TextDecoder().decode(await exportDoc(doc))
  return {hasName:out.includes('张三'),hasPhone:out.includes('13812345678'),hasMojibake:out.includes('ÕÅ'),total:doc.total}
 },fs.readFileSync(gbPath).toString('base64'))
 console.log('GB18030 >100KB:',gbRes)
 assert.equal(gbRes.hasName,false);assert.equal(gbRes.hasPhone,false);assert.equal(gbRes.hasMojibake,false)

 // Test B: Upgraded bert4ner + company.onnx alias & brand recall
 const nerRes=await page.evaluate(async()=>{
  const {readFile,exportDoc}=await import('./testext.js')
  const txt='星海优选与字节跳动达成协议，华为技术提供平台支持，由仝卓和阿依古丽·吐尔逊共同签署，邝明审核。'
  const doc=await readFile(new File([txt],'brands.txt'))
  const out=new TextDecoder().decode(await exportDoc(doc))
  return {out,hits:doc.hits.map(h=>h.k+':'+h.value+'('+h.via+')')}
 })
 console.log('Upgraded NER:',nerRes)
 for(const leaked of ['星海优选','字节跳动','华为技术','仝卓','阿依古丽·吐尔逊','邝明']){
  assert(!nerRes.out.includes(leaked),'Leaked: '+leaked+' in '+nerRes.out)
 }

 // Test C: UI ZIP Archive Upload + nested ZIP unpacking + streaming batch ZIP export
 await page.locator('#language').selectOption('zh-CN')
 await page.locator('input[type=file]').setInputFiles([zipPath])
 await page.waitForFunction(()=>document.querySelectorAll('.queueItem small svg:not(.spin)').length===2,null,{timeout:45000})
 const names=await page.locator('.queueItem .filename').allTextContents()
 console.log('ZIP expanded queue items:',names)
 assert.equal(names.length,2)
 await page.getByRole('button',{name:/批量导出/}).click()
 await page.getByRole('status').filter({hasText:'已保存 2 份'}).waitFor({timeout:20000})

 // Test D: 100-file batch limit enforcement (upload 103 files -> capped at 100)
 await page.getByRole('button',{name:'清空'}).click()
 await page.locator('.welcome').waitFor()
 const manyDir=path.join(tmp,'many');fs.mkdirSync(manyDir)
 const manyFiles=[]
 for(let i=0;i<103;i++){const p=path.join(manyDir,`f${i}.txt`);fs.writeFileSync(p,`联系人：王小明 1380000${String(i).padStart(4,'0')}`);manyFiles.push(p)}
 await page.locator('input[type=file]').setInputFiles(manyFiles)
 await page.waitForFunction(()=>document.querySelectorAll('.queueItem').length===100,null,{timeout:15000})
 const count=await page.locator('.queueItem').count()
 console.log('100-file cap verified, queued:',count)
 assert.equal(count,100)
 console.log('EXTENDED E2E PASSED')
}finally{
 await application.close()
 fs.rmSync('app/testext.js',{force:true})
 fs.rmSync(tmp,{recursive:true,force:true})
}
