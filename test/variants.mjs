import {loadImage,createCanvas,GlobalFonts} from '@napi-rs/canvas'
import fs from 'node:fs'
const src=await loadImage('.build/fixtures/scan.png')
for(const angle of [90,180,6,-90]){
  const size=angle===6?1500:1300
  const c=createCanvas(size,size),g=c.getContext('2d')
  g.fillStyle='#e9e9e9';g.fillRect(0,0,size,size)
  g.translate(size/2,size/2);g.rotate(angle*Math.PI/180);g.drawImage(src,-650,-530)
  fs.writeFileSync('.build/fixtures/tilt'+angle+'.jpg',c.toBuffer('image/jpeg',65))
}
GlobalFonts.registerFromPath('/System/Library/Fonts/Hiragino Sans GB.ttc','testzh')
const c=createCanvas(1110,600),g=c.getContext('2d')
g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.fillStyle='#222';g.font='34px testzh';g.fillText('签字确认区',65,62)
const labels=['#333','#f3cdcf','#3b557c']
labels.forEach((color,i)=>{
 g.save();g.translate(i*353+192,275);g.rotate(.16-i*.13)
 g.strokeStyle=color;g.lineWidth=5;g.fillStyle=color
 g.beginPath();g.arc(0,0,135,0,Math.PI*2);g.stroke()
 g.font='26px testzh';g.fillText('合同专用章',-65,63)
 const s='示例合同股份有限公司'
 for(const [idx,ch] of [...s].entries()){
  g.save();g.rotate((idx-(s.length-1)/2)*.35);g.fillText(ch,-12,-96);g.restore()
 }
 g.restore()
})
fs.writeFileSync('.build/fixtures/seals.png',c.toBuffer('image/png'))
