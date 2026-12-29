import {unzip} from 'fflate'

export const MAX_FILE_BYTES=1073741824 // 1 GB
export const MAX_BATCH_FILES=100
const MAX_ARCHIVE_EXPANDED=1610612736 // 1.5 GB total expanded guard
const MAX_ARCHIVE_ENTRIES=2000
const MAX_ARCHIVE_DEPTH=2

const isUnsafePath=name=>{
 if(!name||name.startsWith('/')||name.includes('\\')||/^[a-zA-Z]:/.test(name))return true
 const parts=name.split('/')
 return parts.some(p=>p==='..'||p==='__proto__'||p==='constructor')
}
const isJunk=name=>{
 const base=name.split('/').pop()||''
 return name.startsWith('__MACOSX/')||base==='.DS_Store'||base.startsWith('._')||base==='Thumbs.db'
}
function unzipAsync(bytes,filter){
 return new Promise((resolve,reject)=>{
  unzip(bytes,{filter},(err,data)=>err?reject(err):resolve(data))
 })
}
export async function expandArchive(file,supportedExts,maxRemaining=MAX_BATCH_FILES,depth=0){
 if(file.size>MAX_FILE_BYTES)throw Error('文件超过 1 GB，请先拆分')
 if(!file.size)throw Error('文件是空的')
 const bytes=new Uint8Array(await file.arrayBuffer())
 if(bytes.length<4||bytes[0]!==0x50||bytes[1]!==0x4b)throw Error('压缩包格式无效或已损坏')
 let totalSize=0,entryCount=0,skipped=0
 const wanted=new Set()
 const raw=await unzipAsync(bytes,info=>{
  if(++entryCount>MAX_ARCHIVE_ENTRIES)throw Error('压缩包内条目过多，请拆分后再试')
  if(info.name.endsWith('/'))return false
  if(isUnsafePath(info.name))throw Error('压缩包包含异常路径，已拒绝读取')
  if(isJunk(info.name))return false
  const ext=info.name.toLowerCase().split('.').pop()
  const isNestedZip=ext==='zip'&&depth<MAX_ARCHIVE_DEPTH
  if(!supportedExts.includes(ext)&&!isNestedZip){skipped++;return false}
  if(info.originalSize>MAX_FILE_BYTES)throw Error('压缩包内单文件超过 1 GB')
  if((totalSize+=info.originalSize)>MAX_ARCHIVE_EXPANDED)throw Error('压缩包解压后超过安全上限，请拆分处理')
  wanted.add(info.name)
  return true
 })
 const files=[]
 const names=[...wanted].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
 for(const name of names){
  if(files.length>=maxRemaining){skipped++;continue}
  const data=raw[name]
  if(!data||!data.length){skipped++;continue}
  const base=name.split('/').pop()
  const ext=base.toLowerCase().split('.').pop()
  const label=file.name+' / '+name
  if(ext==='zip'&&depth<MAX_ARCHIVE_DEPTH){
   const inner=new File([data],base)
   const sub=await expandArchive(inner,supportedExts,maxRemaining-files.length,depth+1)
   files.push(...sub.files)
   skipped+=sub.skipped
  }else{
   const f=new File([data],base)
   Object.defineProperty(f,'archivePath',{value:label,enumerable:false})
   files.push(f)
  }
 }
 if(!files.length&&depth===0)throw Error('压缩包中没有可处理的受支持文件')
 return {files,skipped}
}
