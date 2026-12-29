import builder from 'electron-builder'
import {execFileSync} from 'node:child_process'
import path from 'node:path'
import fs from 'node:fs'
const {Platform,Arch,build}=builder
const cache=path.resolve('.build/cache/electron'),out=path.resolve('.build/release')
fs.mkdirSync('交付',{recursive:true})
if(!fs.existsSync('app/ui.js')||fs.readdirSync('app').some(s=>/^test.*\.js$/.test(s)))throw Error('Run npm run build')
process.env.CSC_IDENTITY_AUTO_DISCOVERY='false'
const targets=process.argv.slice(2)
const config={
 appId:'io.github.alvinyfzhang.angerona.redaction',productName:'Angerona',buildVersion:'1.2.0.0',electronVersion:'45.8.2',electronDist:fs.existsSync(cache+'/electron-v45.8.2-darwin-arm64.zip')?cache:undefined,
 directories:{output:out},asar:true,asarUnpack:['node_modules/onnxruntime-node/bin/**'],npmRebuild:false,
 electronLanguages:['zh-CN','zh-TW','en-US','zh_CN','zh_TW','en'],
 compression:'normal',
 afterPack:async context=>{
   const base=context.electronPlatformName==='darwin'?path.join(context.appOutDir,'Angerona.app','Contents','Resources'):path.join(context.appOutDir,'resources')
   fs.rmSync(path.join(base,'default_app.asar'),{force:true})
   fs.copyFileSync('使用说明.txt',path.join(base,'User Guide.txt'))
   fs.copyFileSync('THIRD-PARTY.txt',path.join(base,'THIRD-PARTY.txt'))
 },
 win:{icon:'build/icon.ico',executableName:'Angerona',signExecutable:false,artifactName:'Angerona-1.2.0-Windows-${arch}-Setup.exe'},
 nsis:{oneClick:true,perMachine:false,runAfterFinish:true,createDesktopShortcut:true,createStartMenuShortcut:true,shortcutName:'Angerona',installerIcon:'build/icon.ico',uninstallerIcon:'build/icon.ico',language:'1033',installerLanguages:['en_US','zh_CN','zh_TW']},
 mac:{icon:'build/icon.icns',identity:null,category:'public.app-category.productivity',hardenedRuntime:false,extendInfo:{CFBundleDevelopmentRegion:'en',LSMinimumSystemVersion:'13.0',NSHumanReadableCopyright:'Angerona · Offline document redaction'}}
}
fs.copyFileSync('使用说明.txt','交付/使用说明.txt')
fs.copyFileSync('THIRD-PARTY.txt','交付/第三方许可.txt')
for(const item of targets.length?targets:['win','win-arm64','arm64','x64']){
 if(!['win','win-arm64','arm64','x64'].includes(item))throw Error('Unexpected target')
 const win=item.startsWith('win'),arch=item.endsWith('arm64')?Arch.arm64:Arch.x64
 const plat=win?'win32':'darwin',archStr=arch===Arch.arm64?'arm64':'x64'
 const loc=path.join(out,item)
 const filesFilter=[
  'app/**','package.json','!**/*.map',
  '!node_modules/**/*',
  'node_modules/onnxruntime-node/package.json',
  'node_modules/onnxruntime-node/dist/**',
  'node_modules/onnxruntime-node/node_modules/onnxruntime-common/package.json',
  'node_modules/onnxruntime-node/node_modules/onnxruntime-common/dist/**',
  'node_modules/onnxruntime-common/package.json',
  'node_modules/onnxruntime-common/dist/**',
  `node_modules/onnxruntime-node/bin/napi-v6/${plat}/${archStr}/**`
 ]
 const files=await build({targets:win?Platform.WINDOWS.createTarget(['nsis'],arch):Platform.MAC.createTarget(['dir'],arch),config:{...structuredClone({...config,afterPack:undefined}),files:filesFilter,afterPack:config.afterPack,directories:{output:loc}},publish:'never'})
 if(win){
  const file=files.find(n=>n.endsWith('.exe'))
  if(!file)throw Error('Missing Windows installer')
  const dest='Angerona-1.2.0-Windows-'+(arch===Arch.arm64?'arm64':'x64')+'-Setup.exe'
  fs.copyFileSync(file,path.join('交付',dest))
 }else{
  const app=path.join(loc,fs.readdirSync(loc).find(f=>/^mac(-arm64)?$/.test(f)),'Angerona.app')
  const binDir=path.join(app,'Contents','Resources','app.asar.unpacked','node_modules','onnxruntime-node','bin','napi-v6',plat,archStr)
  if(fs.existsSync(binDir))for(const f of fs.readdirSync(binDir))execFileSync('codesign',['--force','-s','-',path.join(binDir,f)],{stdio:'inherit'})
  execFileSync('codesign',['--force','--deep','-s','-',app],{stdio:'inherit'})
  execFileSync('codesign',['--verify','--strict','--deep',app],{stdio:'inherit'})
  const dir=path.resolve(loc,'disk')
  if(fs.existsSync(dir))fs.renameSync(dir,dir+'-previous-'+Date.now())
  fs.mkdirSync(dir,{recursive:true})
  fs.renameSync(app,path.join(dir,'Angerona.app'))
  if(!fs.existsSync(dir+'/Applications'))fs.symlinkSync('/Applications',dir+'/Applications')
  fs.copyFileSync('使用说明.txt',dir+'/User Guide.txt')
  execFileSync('hdiutil',['create','-volname','Angerona 1.2','-fs','HFS+','-format','UDZO','-srcfolder',dir,'-ov','交付/Angerona-1.2.0-macOS-'+(item==='arm64'?'AppleSilicon':'Intel')+'.dmg'],{stdio:'inherit'})
 }
}
