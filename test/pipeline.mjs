import {_electron as electron} from 'playwright-core'
import {build} from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
await build({entryPoints:['src/document.mjs'],outfile:'app/test.js',bundle:true,format:'esm',platform:'browser',target:'chrome136'})
const application=await electron.launch({args:['.'],env:{...process.env,ANGERONA_TEST:'1'}})
const outputs='.build/output/'
fs.mkdirSync(outputs,{recursive:true})
try{
 const page=await application.firstWindow()
 page.on('console',msg=>{if(['error','warning'].includes(msg.type()))console.log(msg.type(),msg.text().slice(0,480))})
 page.on('pageerror',err=>console.error(err.message))
 page.on('request',req=>{if(/^https?:/.test(req.url()))throw Error('Network request')})
 const files=process.argv.slice(2)
 for(const f of files.length?files:fs.readdirSync('.build/fixtures').filter(f=>!f.startsWith('.'))){
   const input=fs.readFileSync(path.join('.build/fixtures',f))
   const start=Date.now()
   try{
   const out=await page.evaluate(async({name,b64})=>{
     const {readFile,exportDoc}=await import('./test.js')
     const doc=await readFile(new File([Uint8Array.fromBase64(b64)],name))
     const data=await exportDoc(doc)
     return {data:data.toBase64(),hits:doc.hits.length,redacted:doc.blocks.map(b=>b.output).join('\n'),warnings:[...doc.warnings],pages:doc.pages.map(p=>[p.issues,p.visual]),ext:doc.ext}
   },{name:f,b64:input.toString('base64')})
   fs.writeFileSync(outputs+f+'.'+out.ext,Buffer.from(out.data,'base64'))
   fs.writeFileSync(outputs+f+'.preview',out.redacted)
   console.log(f,Date.now()-start,'ms',out.hits,out.warnings,JSON.stringify(out.pages))
   }catch(err){console.error(f,err.message,err.stack?.slice(0,400));process.exitCode=1}
 }
}finally{await application.close();fs.rmSync('app/test.js',{force:true})}
