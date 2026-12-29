import {createCanvas,GlobalFonts} from '@napi-rs/canvas'
import {writeFileSync,mkdirSync} from 'node:fs'
mkdirSync('.build/fixtures',{recursive:true})
GlobalFonts.registerFromPath('/System/Library/Fonts/Hiragino Sans GB.ttc','testzh')
const c=createCanvas(1300,1060)
const g=c.getContext('2d')
g.fillStyle='white';g.fillRect(0,0,c.width,c.height)
g.fillStyle='#222';g.font='bold 55px testzh';g.fillText('信息技术服务合作备忘录',60,105)
const lines=['甲方：上海远杉网络科技有限公司','乙方：杭州青鹿信息技术有限公司','签约代表：王小明','联系电话：13812345678','办公地址：浙江省杭州市西湖区文一路15号','含税报价为人民币126,800.00元。','如有未尽事项，双方协商解决。','下方为签字盖章区']
g.font='40px testzh'
lines.forEach((line,i)=>g.fillText(line,62,218+i*94))
g.strokeStyle='#d02827';g.lineWidth=9
g.beginPath();g.arc(1010,835,139,0,Math.PI*2);g.stroke()
g.fillStyle='#d02827';g.font='44px testzh';g.fillText('合同专用章',900,845)
writeFileSync('.build/fixtures/scan.png',c.toBuffer('image/png'))
writeFileSync('.build/fixtures/photo.jpg',c.toBuffer('image/jpeg',88))
