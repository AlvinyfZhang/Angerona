import {_electron as electron} from 'playwright-core'
import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs'
import {unzipSync} from 'fflate'
import {PDFDocument} from 'pdf-lib'
const architecture=process.argv[2]||'arm64'
const executablePath=path.resolve('.build/release/'+architecture+'/disk/Angerona.app/Contents/MacOS/Angerona')
const dir=fs.mkdtempSync(path.resolve('.build/saved-copy-'))
const app=await electron.launch({executablePath,env:{...process.env,ANGERONA_TEST:'1'},args:['--user-data-dir='+dir],timeout:95000})
try{
 const page=await app.firstWindow()
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].hide())
 await page.locator('.welcome').waitFor()
 const destination=path.join(dir,'最终输出.zip')
 await app.evaluate(({dialog},filePath)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath})},destination)
 const input=['memo.txt','mixed.pdf','contract.docx','quote.xlsx','deck.pptx','photo.jpg'].map(n=>path.resolve('.build/fixtures',n))
 const before=input.map(n=>fs.readFileSync(n))
 await page.locator('input[type=file]').setInputFiles(input)
 await page.waitForFunction(()=>document.querySelectorAll('.queueItem small svg:not(.spin)').length===6,null,{timeout:150000})
 await page.getByRole('button',{name:/Export ZIP/}).click()
 await page.getByRole('status').filter({hasText:'Saved 6 copies'}).waitFor({timeout:20000})
 const exported=fs.readFileSync(destination)
 const content=unzipSync(exported)
 assert.deepEqual(Object.keys(content).map(s=>s.split('.').pop()),['txt','pdf','docx','xlsx','pptx','png'])
 for(const [name,data] of Object.entries(content)){
   if(name.endsWith('pdf'))assert.equal((await PDFDocument.load(data)).getPageCount(),2)
   if(name.endsWith('png'))assert.equal(data[0],137)
   if(name.endsWith('txt'))assert(!new TextDecoder().decode(data).includes('王小明'))
   if(name.endsWith('x'))assert(Object.keys(unzipSync(data)).includes('[Content_Types].xml'))
 }
 await page.getByRole('button',{name:/Export ZIP/}).click()
 await page.getByRole('status').filter({hasText:'File already exists'}).waitFor({timeout:20000})
 assert.deepEqual(fs.readFileSync(destination),exported)
 input.forEach((n,i)=>assert.deepEqual(before[i],fs.readFileSync(n)))
 console.log('PACKAGED: six-format export and overwrite rejection verified',architecture,exported.length)
}finally{await app.close()}
