import fs from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import ico from 'png-to-ico'
import {execFileSync} from 'node:child_process'

const image=await loadImage('build/angerona.png')
const dir='.build/Angerona.iconset'
fs.mkdirSync(dir,{recursive:true})
for(const n of [16,32,128,256,512])for(const factor of [1,2]){
 const size=n*factor
 const canvas=createCanvas(size,size)
 const ctx=canvas.getContext('2d')
 ctx.imageSmoothingEnabled=true
 ctx.imageSmoothingQuality='high'
 ctx.drawImage(image,0,0,size,size)
 const png=canvas.toBuffer('image/png')
 if(size===128)fs.writeFileSync('build/angerona-ui.png',png)
 fs.writeFileSync(dir+'/icon_'+n+'x'+n+(factor===2?'@2x':'')+'.png',png)
}
fs.writeFileSync('build/icon.ico',await ico(['16x16','32x32','32x32@2x','128x128','256x256'].map(i=>dir+'/icon_'+i+'.png')))
if(process.platform==='darwin')execFileSync('iconutil',['-c','icns',dir,'-o','build/icon.icns'])
