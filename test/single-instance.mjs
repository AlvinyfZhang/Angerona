import {_electron as electron} from 'playwright-core'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs'
const architecture=process.argv[2]||'arm64'
const executablePath=path.resolve('.build/release/'+architecture+'/disk/Angerona.app/Contents/MacOS/Angerona')
const dir=fs.mkdtempSync(path.resolve('.build/instance-'))
const args=['--user-data-dir='+dir]
const env={...process.env,ANGERONA_TEST:'1'}
const first=await electron.launch({executablePath,env,args,timeout:90000})
try{
 const page=await first.firstWindow()
 await page.locator('.welcome').waitFor()
 assert.equal(await page.title(),'Angerona · Offline document redaction')
 if(process.platform==='darwin')assert.equal(await first.evaluate(({app})=>app.dock.isVisible()),false)
 await page.getByRole('button',{name:'Paste text'}).click()
 await page.locator('.pasted').fill('Preserve the active review')
 for(let i=0;i<2;i++){
   await promisify(execFile)(executablePath,args,{env,timeout:15000})
   assert.equal(await first.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length),1)
   assert.equal(await page.locator('.pasted').inputValue(),'Preserve the active review')
 }
 console.log('PASS: one window after three launches, test Dock entry hidden, unsaved input unchanged')
}finally{await first.close()}
