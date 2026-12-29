import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {execFileSync as run} from 'node:child_process'
import {listPackage,extractFile} from '@electron/asar'
const root='交付',dist=fs.readdirSync(root).filter(s=>/\.(dmg|exe)$/.test(s)).sort()
assert.equal(dist.length,4)
const sha=b=>createHash('sha256').update(b).digest('hex')
const digests=[]
const seven=fs.globSync('.build/cache/builder/7zip@*/*/bin/7zz')[0]||'7zz'
const testDir=fs.mkdtempSync(path.resolve('.build/verify-'))
function verifyAsar(archive){
 const files=listPackage(archive)
 assert(!files.includes('/app/test.js'))
 assert.equal(JSON.parse(extractFile(archive,'package.json')).version,'1.2.0')
 assert(files.includes('/app/messages.json'))
 assert.equal(JSON.parse(extractFile(archive,'package.json')).main,'app/main.cjs')
 const appFiles=fs.readdirSync('app',{recursive:true}).filter(f=>fs.statSync('app/'+f).isFile())
 for(const file of appFiles){
  assert(files.includes('/app/'+file),'Missing '+file)
  assert.equal(sha(extractFile(archive,'app/'+file)),sha(fs.readFileSync('app/'+file)),file)
 }
 console.log('Application resources compared:',appFiles.length)
}
let total=0
for(const name of dist){
 const file=path.resolve(root,name),stat=fs.statSync(file)
 assert(stat.size<1000000000&&stat.size>60000000)
 total+=stat.size
 const hash=sha(fs.readFileSync(file))
 digests.push(hash+'  '+name)
 console.log(name,stat.size,hash)
 if(name.endsWith('.exe')){
   const dest=path.join(testDir,name.includes('arm64')?'w-arm64':'w-x64')
   fs.mkdirSync(dest)
   const list=run(seven,['l',file],{encoding:'utf8'})
   assert(list.includes('NSIS-3 Unicode'))
   const entry=list.match(/\$PLUGINSDIR\/app-[\w-]+\.7z/)[0]
   run(seven,['e',file,entry,'-o'+dest,'-y'])
   const arc=path.join(dest,path.basename(entry))
   run(seven,['t',arc])
   run(seven,['x',arc,'resources/app.asar','Angerona.exe','-o'+dest,'-y'])
   const pe=fs.readFileSync(dest+'/Angerona.exe')
   const machine=pe.readUInt16LE(pe.readUInt32LE(0x3c)+4)
   assert.equal(machine,name.includes('arm64')?0xaa64:0x8664)
   verifyAsar(dest+'/resources/app.asar')
   console.log('NSIS + embedded 7z + Windows PE architecture OK')
 }else{
   const mounted=path.join(testDir,'disk-'+path.basename(name,'.dmg'))
   run('hdiutil',['verify',file],{stdio:'pipe'})
   fs.mkdirSync(mounted,{recursive:true})
   run('hdiutil',['attach','-nobrowse','-noautoopen','-readonly','-mountpoint',mounted,file])
   try{
    const app=mounted+'/Angerona.app'
    run('codesign',['--verify','--deep','--strict',app])
    assert.equal(run('lipo',['-archs',app+'/Contents/MacOS/Angerona'],{encoding:'utf8'}).trim(),name.includes('Intel')?'x86_64':'arm64')
    assert.equal(fs.readlinkSync(mounted+'/Applications'),'/Applications')
    assert.equal(sha(fs.readFileSync(mounted+'/User Guide.txt')),sha(fs.readFileSync('使用说明.txt')))
    verifyAsar(app+'/Contents/Resources/app.asar')
    console.log('DMG + app ad hoc signature + macOS architecture OK')
   }finally{run('hdiutil',['detach',mounted])}
 }
}
// The size limit applies to each independent, architecture-specific installer.
console.log('Combined installer bytes:',total)
fs.writeFileSync(path.join(root,'SHA256SUMS.txt'),digests.join('\n')+'\n')
fs.rmSync(testDir,{recursive:true,force:true})
