const {app,BrowserWindow,session,protocol,ipcMain,dialog,Menu}=require('electron')
const path=require('node:path')
const fs=require('node:fs/promises')
const messages=require('./messages.json')
const languages=['en','zh-CN','zh-TW']
let language='en'
const text=key=>messages[key][languages.indexOf(language)]
const origin='angerona://app/'
const automation=process.env.ANGERONA_TEST==='1'
const testing=!app.isPackaged&&automation
if(process.platform==='darwin'&&automation)app.setActivationPolicy('accessory')
if(testing)app.setPath('userData',path.resolve('.build/test-angerona'))
app.setName('Angerona')
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('disable-component-update')
app.commandLine.appendSwitch('disable-sync')
app.commandLine.appendSwitch('disable-breakpad')
app.commandLine.appendSwitch('disable-domain-reliability')
app.commandLine.appendSwitch('no-pings')
app.commandLine.appendSwitch('disable-features','Translate,MediaRouter,OptimizationHints,AutofillServerCommunication')
protocol.registerSchemesAsPrivileged([{scheme:'angerona',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true,codeCache:false}}])
const types={html:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',png:'image/png',svg:'image/svg+xml',txt:'text/plain',wasm:'application/wasm'}
let win
const primary=app.requestSingleInstanceLock()
if(!primary)app.quit()
function bringForward(){
 if(!win||win.isDestroyed()||automation)return
 if(win.isMinimized())win.restore()
 win.show()
 win.focus()
}
if(primary)app.on('second-instance',bringForward)
function openApp(){
 if(win&&!win.isDestroyed()){bringForward();return}

 const ses=session.fromPartition('memory',{cache:false})
 ses.setPermissionCheckHandler(()=>false)
 ses.setPermissionRequestHandler((_wc,_p,cb)=>cb(false))
 ses.on('will-download',e=>e.preventDefault())
 ses.webRequest.onBeforeRequest((req,cb)=>cb({cancel:!(req.url.startsWith(origin)||req.url.startsWith('blob:angerona://app/')||req.url.startsWith('data:'))}))
 if(!ses.protocol.isProtocolHandled('angerona'))ses.protocol.handle('angerona',async req=>{
  const file=new URL(req.url).pathname.slice(1)||'index.html'
  if(!/^[A-Za-z0-9_./-]+$/.test(file)||file.includes('..')||file.endsWith('.cjs'))return new Response(null,{status:403})
  try{return new Response(await fs.readFile(path.join(__dirname,file)),{headers:{'Content-Type':(types[file.split('.').pop()]||'application/octet-stream')+'','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; base-uri 'none'; form-action 'none'; script-src 'self' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' blob: data:; worker-src 'self' blob:; connect-src 'self' blob: data:; frame-ancestors 'none'"}})}
  catch{return new Response(null,{status:404})}
 })
 win=new BrowserWindow({title:text('title'),width:1370,height:892,minWidth:1020,minHeight:690,show:false,backgroundColor:'#f6f7f7',autoHideMenuBar:true,
  webPreferences:{preload:path.join(__dirname,'preload.cjs'),devTools:testing,nodeIntegration:false,sandbox:true,contextIsolation:true,webSecurity:true,session:ses,spellcheck:false,autoplayPolicy:'user-gesture-required'}})
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 win.webContents.on('will-navigate',event=>event.preventDefault())
 win.webContents.on('will-attach-webview',event=>event.preventDefault())
 win.once('ready-to-show',bringForward)
 win.on('closed',()=>win=null)
 win.loadURL(origin+'index.html')
}
function refreshMenu(){
 const item=(role,key=role)=>({role,label:text(key)})
 Menu.setApplicationMenu(process.platform==='darwin'?Menu.buildFromTemplate([
   {label:text('brand'),submenu:[item('about'),{type:'separator'},item('hide'),item('quit')]},
   {label:text('edit'),submenu:[item('undo'),item('redo'),{type:'separator'},item('cut'),item('copy'),item('paste'),item('selectAll','all')]},
   {label:text('window'),submenu:[item('minimize'),item('togglefullscreen','maximize'),item('close')]}
 ]):null)
}
if(primary)app.whenReady().then(async()=>{
 if(process.platform==='darwin'&&automation)app.dock.hide()
 if(process.platform==='darwin'&&app.isPackaged&&!automation){
  app.dock.setIcon(path.join(process.resourcesPath,'icon.icns'))
 }
 const file=path.join(app.getPath('userData'),'language.txt')
 try{
  const stored=(await fs.readFile(file,'utf8')).trim()
  if(languages.includes(stored))language=stored
 }catch{}
 refreshMenu()
 ipcMain.on('language:get',event=>{event.returnValue=language})
 let writes=Promise.resolve()
 ipcMain.handle('language:set',(event,value)=>{
   if(event.senderFrame?.url!==origin+'index.html'||!languages.includes(value))return false
   language=value
   refreshMenu()
   writes=writes.then(()=>fs.writeFile(file,value,{mode:0o600})).then(()=>true,()=>false)
   return writes
 })
 ipcMain.handle('save-copy',async (event,name,data)=>{
  if(event.senderFrame?.url!==origin+'index.html'||!(data instanceof Uint8Array)||!/^(?:Redacted|脱敏|已遮蔽)[\d_-]*\.(docx|xlsx|pptx|txt|md|csv|tsv|log|pdf|png|zip)$/i.test(name))return 'error'
  const ext=name.split('.').pop()
  try{
   const choice=testing?{filePath:path.resolve('.build/output',name)}:await dialog.showSaveDialog(win,{title:text('saveTitle'),defaultPath:name,filters:[{name:ext.toUpperCase(),extensions:[ext]}]})
   if(choice.canceled||!choice.filePath)return 'cancel'
   const target=choice.filePath.toLowerCase().endsWith('.'+ext)?choice.filePath:choice.filePath+'.'+ext
   await fs.writeFile(target,data,{flag:'wx',mode:0o600})
   return 'ok'
  }catch(e){return e.code==='EEXIST'?'exists':'error'}
 })
 openApp()
 app.on('activate',()=>{if(!win||win.isDestroyed())openApp();else bringForward()})
})
app.on('window-all-closed',()=>app.quit())
