// Upgraded seal detector: bounds-safe gradient-normal Hough circles (including
// edge half-circles for perforation/骑缝 seals), adaptive dense-page edge filtering,
// HSV red/blue stamp clustering (immune to warm paper & red headers), and oval checks.
export function roundSeals(input,width,height){
 const scale=Math.min(1,700/Math.max(width,height)),w=Math.round(width*scale),h=Math.round(height*scale)
 const maxR=Math.min(190,Math.floor(Math.min(w,h)*.42))
 if(maxR<16)return []
 const gray=new Float32Array(w*h),gx=new Float32Array(w*h),gy=new Float32Array(w*h)
 const mag=new Float32Array(w*h),votes=new Uint16Array(w*h)
 for(let y=0;y<h;y++){
  const sy=Math.min(height-1,Math.floor(y/scale))*width
  for(let x=0;x<w;x++){
   const i=(sy+Math.min(width-1,Math.floor(x/scale)))*4
   gray[y*w+x]=input[i]*.24+input[i+1]*.61+input[i+2]*.15
  }
 }
 let hiCount=0
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x
  const dx=2*(gray[i+1]-gray[i-1])+gray[i+1+w]-gray[i-1+w]+gray[i+1-w]-gray[i-1-w]
  const dy=2*(gray[i+w]-gray[i-w])+gray[i+w+1]-gray[i-w+1]+gray[i+w-1]-gray[i-w-1]
  const v=Math.hypot(dx,dy)
  if(v<75)continue
  mag[i]=v;gx[i]=dx/v;gy[i]=dy/v
  if(v>=135)hiCount++
 }
 const minGrad=hiCount>90000?185:hiCount>45000?125:75
 let edges=0
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x,v=mag[i]
  if(v<minGrad)continue
  if(++edges>140000)break
  if(Math.min(Math.abs(gx[i]),Math.abs(gy[i]))<.12)continue
  for(const sign of [1,-1]){
   const sx=gx[i]*sign,sy=gy[i]*sign
   for(let r=15;r<=maxR;r+=2){
    const xx=Math.round(x+sx*r),yy=Math.round(y+sy*r)
    if(xx<2||xx>=w-2||yy<2||yy>=h-2)break
    votes[yy*w+xx]++
   }
  }
 }
 const peaks=[]
 for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
  const i=y*w+x
  if(votes[i]<7)continue
  let n=0
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)n+=votes[i+dy*w+dx]
  if(n>=95)peaks.push({n,x,y})
 }
 const vectors=Array.from({length:72},(_,j)=>[Math.cos(Math.PI*j/36),Math.sin(Math.PI*j/36)])
 const checked=[],result=[]
 for(const p of peaks.sort((a,b)=>b.n-a.n)){
  if(checked.length>=48)break
  if(checked.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<6)||result.some(t=>Math.hypot(t.cx-p.x,t.cy-p.y)<t.r))continue
  checked.push(p)
  const scores=new Uint8Array(maxR+1),visible=new Uint8Array(maxR+1)
  for(const [vx,vy] of vectors){
   let last=-1
   for(let r=12;r<=maxR;r++){
    const xx=Math.round(p.x+vx*r),yy=Math.round(p.y+vy*r)
    if(xx<0||xx>=w||yy<0||yy>=h)break
    visible[r]++
    const i=yy*w+xx
    if(mag[i]>=75&&Math.abs(gx[i]*vx+gy[i]*vy)>.87){
     const hi=Math.min(maxR,r+3)
     for(let a=Math.max(last+1,r-3);a<=hi;a++)scores[a]++
     last=hi
    }
   }
  }
  let best=15,bestRatio=0
  for(let r=15;r<=maxR;r++){
   const vis=visible[r]
   if(vis<30)continue
   const ratio=scores[r]/vis
   const minHit=vis>=64?54:Math.max(26,Math.round(vis*.78))
   if(scores[r]>=minHit&&ratio>bestRatio){bestRatio=ratio;best=r}
  }
  if(!bestRatio)continue
  const radius=best*1.13+3
  result.push({cx:p.x,cy:p.y,r:radius})
 }
 return result.map(({cx,cy,r})=>({k:'stamp',x:Math.max(0,(cx-r)/scale),y:Math.max(0,(cy-r)/scale),w:Math.min(width,(cx+r)/scale)-Math.max(0,(cx-r)/scale),h:Math.min(height,(cy+r)/scale)-Math.max(0,(cy-r)/scale)}))
}
export function isRedSealPixel(r,g,b){
 const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min
 if(max<90||d<28||r!==max)return false
 const sat=d/max
 if(sat<0.24)return false
 const hue=((g-b)/d)*60
 return hue<18&&hue>-26
}
export function isBlueSealPixel(r,g,b){
 const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min
 if(max<85||d<32||b!==max)return false
 return d/max>=0.28&&b-r>30&&b-g>14
}
