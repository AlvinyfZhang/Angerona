// Vote along gradient normals, then verify the circumference. This also works on
// grayscale scans where hue has been lost. A match is only a review candidate.
export function roundSeals(input,width,height){
 const scale=Math.min(1,700/Math.max(width,height)),w=Math.round(width*scale),h=Math.round(height*scale)
 const maxR=Math.min(190,Math.floor(Math.min(w,h)*.42))
 if(maxR<16)return []
 const gray=new Float32Array(w*h),gx=new Float32Array(w*h),gy=new Float32Array(w*h)
 const votes=new Uint16Array(w*h)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=(Math.floor(y/scale)*width+Math.floor(x/scale))*4
   gray[y*w+x]=input[i]*.24+input[i+1]*.61+input[i+2]*.15
 }
 let edges=0
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
   const i=y*w+x
   const dx=2*(gray[i+1]-gray[i-1])+gray[i+1+w]-gray[i-1+w]+gray[i+1-w]-gray[i-1-w]
   const dy=2*(gray[i+w]-gray[i-w])+gray[i+w+1]-gray[i-w+1]+gray[i+w-1]-gray[i-w-1]
   const value=Math.sqrt(dx*dx+dy*dy)
   if(value<75)continue
   gx[i]=dx/value;gy[i]=dy/value
   if(++edges>130000)return []
   if(Math.min(Math.abs(dx),Math.abs(dy))<value*.12)continue
   for(const sign of [1,-1]){
    const sx=gx[i]*sign,sy=gy[i]*sign
    for(let r=15;r<=maxR;r+=2){
     const xx=Math.round(x+sx*r),yy=Math.round(y+sy*r)
     if(xx<r*.74||xx>=w-r*.74||yy<r*.74||yy>=h-r*.74)break
     votes[yy*w+xx]++
    }
   }
 }
 const peaks=[]
 for(let i=2*w;i<votes.length-2*w;i++){
   if(votes[i]<7)continue
   let n=0
   for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)n+=votes[i+y*w+x]
   if(n>=115)peaks.push({n,x:i%w,y:Math.floor(i/w)})
 }
 const vectors=Array.from({length:72},(_,j)=>[Math.cos(Math.PI*j/36),Math.sin(Math.PI*j/36)])
 const checked=[],result=[]
 for(const p of peaks.sort((a,b)=>b.n-a.n)){
   if(checked.length>=36)break
   if(checked.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<6)||result.some(t=>Math.hypot(t.cx-p.x,t.cy-p.y)<t.r))continue
   checked.push(p)
   const scores=new Uint8Array(maxR+1)
   for(const [x,y] of vectors){
     let last=-1
     for(let r=12;r<=maxR;r++){
      const i=Math.round(p.y+y*r)*w+Math.round(p.x+x*r)
      if(Math.abs(gx[i]*x+gy[i]*y)>.89){
       for(let a=Math.max(last+1,r-3);a<=r+3;a++)scores[a]++
       last=r+3
      }
     }
   }
   let best=15
   for(let i=16;i<=maxR;i++)if(scores[i]>=scores[best])best=i
   if(scores[best]<58)continue
   const radius=best*1.13+3
   result.push({cx:p.x,cy:p.y,r:radius})
 }
 return result.map(({cx,cy,r})=>({k:'stamp',x:(cx-r)/scale,y:(cy-r)/scale,w:2*r/scale,h:2*r/scale}))
}
