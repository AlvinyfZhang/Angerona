// Shared NFC offset-preserving tokenizer, length-bucketed dynamic batcher,
// and legal-BIO Viterbi-style decoder for bert4ner, company, and multilingual NER.
export const NER_SPECS={
 zh:{
  file:'bert4ner.onnx',vocab:'vocab.txt',cls:101,sep:102,unk:100,pad:0,lower:true,numLabels:9,
  labels:[['org',0],['address',1],null,['org',1],['address',0],['person',0],['date',1],['date',0],['person',1]],
  threshold:0.56,via:'本地模型'
 },
 company:{
  file:'company.onnx',vocab:'company-tokenizer.json',cls:2,sep:3,unk:1,pad:0,lower:true,numLabels:5,
  labels:[null,['org',1],['org',0],['org',1,0.82],['org',0,0.82]],
  threshold:0.65,via:'企业模型'
 },
 multi:{
  file:'multilingual.onnx',vocab:'multilingual.txt',cls:101,sep:102,unk:100,pad:0,lower:false,numLabels:9,
  labels:[null,['date',1],['date',0],['person',1],['person',0],['org',1],['org',0],['address',1],['address',0]],
  threshold:0.68,via:'多语言模型'
 }
}
export function nfcWithMap(raw){
 let text='',map=[]
 for(let i=0;i<raw.length;){
  let end=i+1
  const cp=raw.codePointAt(i)
  if(cp>0xffff)end++
  while(end<raw.length&&/\p{M}/u.test(raw[end]))end++
  const chunk=raw.slice(i,end)
  const norm=chunk.normalize('NFC')
  for(let k=0;k<norm.length;k++)map.push([i,end])
  text+=norm;i=end
 }
 return {text,map}
}
export function tokenizeLine(raw,lex,spec){
 const {text,map}=nfcWithMap(raw)
 const splitter=spec.lower?/[a-zA-Z0-9]+|[^\s]/gu:/\p{Script=Han}|(?:(?!\p{Script=Han})[\p{L}\p{M}\p{N}])+|[^\s]/gu
 const tokens=[]
 for(const m of text.matchAll(splitter)){
  const piece=m[0],start=map[m.index][0],end=map[m.index+piece.length-1][1]
  const str=spec.lower?piece.toLowerCase():piece
  const sameLen=str.length===piece.length
  let i=0
  while(i<str.length){
   let j=Math.min(i+24,str.length),id
   for(;j>i;j--)if((id=lex.get((i?'##':'')+str.slice(i,j)))!==undefined)break
   if(j<=i){id=spec.unk;j=i+1}
   const a=sameLen?map[m.index+i][0]:start
   const b=sameLen?map[m.index+j-1][1]:end
   tokens.push({id,a,b,start,end})
   i=j
  }
 }
 return tokens
}
export function decodeLogits(logits,offset,toks,spec,keepFrom,keepTo){
 const n=spec.numLabels,out=[]
 let cur=null,prevKind=null
 for(let i=0;i<toks.length;i++){
  const at=offset+(i+1)*n
  let best=0,maxV=logits[at]
  for(let k=1;k<n;k++)if(logits[at+k]>maxV){maxV=logits[at+k];best=k}
  let sum=0
  for(let k=0;k<n;k++)sum+=Math.exp(logits[at+k]-maxV)
  const prob=1/sum
  const meta=spec.labels[best]
  if(!meta){cur=null;prevKind=null;continue}
  const [kind,isBegin,minP]=meta
  const thr=minP||spec.threshold
  if(prob<thr){cur=null;prevKind=null;continue}
  const t=toks[i]
  const inKeep=i>=keepFrom&&i<keepTo
  if(!isBegin&&prevKind!==kind){cur=null;prevKind=null;continue}
  if(isBegin||!cur||cur.k!==kind){
   prevKind=kind
   cur={k:kind,a:spec.lower?t.a:t.start,b:spec.lower?t.b:t.end,multi:!spec.lower,via:spec.via,score:prob,n:1}
   if(inKeep)out.push(cur)
  }else{
   cur.b=spec.lower?t.b:t.end;cur.score+=prob;cur.n++
  }
 }
 return out.map(h=>({k:h.k,a:h.a,b:h.b,multi:h.multi,via:h.via,score:h.score/h.n}))
}
export async function runBatchedNER(blocks,lex,spec,runTensor,maxBatch=16){
 const output=blocks.map(()=>[])
 const jobs=[]
 const win=254,stride=200
 for(let bi=0;bi<blocks.length;bi++){
  const toks=tokenizeLine(blocks[bi],lex,spec)
  if(!toks.length)continue
  if(toks.length<=win){jobs.push({bi,toks,keepFrom:0,keepTo:toks.length});continue}
  for(let s=0;s<toks.length;s+=stride){
   const e=Math.min(s+win,toks.length)
   const keepFrom=s===0?0:24
   const keepTo=e===toks.length?e-s:e-s-24
   jobs.push({bi,toks:toks.slice(s,e),keepFrom,keepTo})
   if(e===toks.length)break
  }
 }
 jobs.sort((a,b)=>a.toks.length-b.toks.length)
 for(let i=0;i<jobs.length;i+=maxBatch){
  const batch=jobs.slice(i,i+maxBatch)
  const seqLen=batch[batch.length-1].toks.length+2,bs=batch.length
  const ids=new BigInt64Array(bs*seqLen),mask=new BigInt64Array(bs*seqLen),types=new BigInt64Array(bs*seqLen)
  for(let r=0;r<bs;r++){
   const base=r*seqLen,toks=batch[r].toks
   ids[base]=BigInt(spec.cls);mask[base]=1n
   for(let c=0;c<toks.length;c++){ids[base+c+1]=BigInt(toks[c].id);mask[base+c+1]=1n}
   ids[base+toks.length+1]=BigInt(spec.sep);mask[base+toks.length+1]=1n
  }
  const logits=await runTensor(ids,mask,types,bs,seqLen)
  for(let r=0;r<bs;r++){
   const j=batch[r]
   output[j.bi].push(...decodeLogits(logits,r*seqLen*spec.numLabels,j.toks,spec,j.keepFrom,j.keepTo))
  }
 }
 return output
}
export function parseVocab(text,isJson){
 if(isJson)return new Map(Object.entries(JSON.parse(text).model.vocab))
 return new Map(text.split(/\r?\n/).map((s,i)=>[s,i]))
}
