import {_electron as electron} from 'playwright-core'
import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs'
const architecture=process.argv[2]||'arm64'
const executablePath=path.resolve('.build/release/'+architecture+'/disk/Angerona.app/Contents/MacOS/Angerona')
const dir=path.resolve('.build/test-release-'+architecture)
fs.mkdirSync(dir,{recursive:true})
const app=await electron.launch({executablePath,env:{...process.env,ANGERONA_TEST:'1'},args:['--user-data-dir='+dir],timeout:95000})
try{
 const page=await app.firstWindow()
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].hide())
 await page.locator('.welcome').waitFor()
 const meta=await app.evaluate(({app})=>[app.isPackaged,app.getName(),app.getVersion(),app.getPath('userData')])
 assert.equal(meta[0],true);assert.equal(meta[1],'Angerona');await page.locator('#language').selectOption('en');console.log(meta)
 const network=[]
 page.on('request',req=>{if(/^https?:|^wss?:/.test(req.url()))network.push(req.url())})
 page.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,200))})
 await page.locator('input[type=file]').setInputFiles(['.build/fixtures/mixed.pdf','.build/fixtures/contract.docx'])
 const start=Date.now()
 let prev=''
 while(true){
   const status=(await page.locator('.queueItem small').allTextContents()).join(' ｜ ')
   if(status!==prev)console.log('Elapsed ms',Date.now()-start,status)
   prev=status
   if(status.includes('Could not open'))throw Error(await page.locator('.loading').innerText())
   if((await page.locator('.queueItem small svg:not(.spin)').count())===2)break
   if(Date.now()-start>480000)throw Error('Processing timeout '+status)
   await page.waitForTimeout(1200)
 }
 console.log(await page.locator('.queueItem small').allTextContents())
 assert((await page.locator('.queueItem small').allTextContents()).every(s=>parseInt(s)>20))
 await page.getByRole('button',{name:'Next page'}).click()
 await page.getByRole('button',{name:'Preview'}).click()
 assert((await page.locator('.opaque').count())>=7)
 assert.deepEqual(network,[])
 assert.equal(await page.evaluate(async()=>{try{await fetch('https://example.invalid/');return 'bad'}catch{return 'blocked'}}),'blocked')
 assert(await page.evaluate(()=>typeof window.angerona.save==='function'&&typeof window.require==='undefined'))
 assert.equal(await page.evaluate(()=>window.angerona.save('../invalid',new Uint8Array([0]))),'error')
 console.log(architecture,'PACKAGED SMOKE PASSED')
}finally{await app.close()}
