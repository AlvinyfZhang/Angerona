const ID_PROV=new Set('11,12,13,14,15,21,22,23,31,32,33,34,35,36,37,41,42,43,44,45,46,50,51,52,53,54,61,62,63,64,65,71,81,82,83'.split(','))
const ID_W=[7,9,10,5,8,4,2,1,6,3,7,9,10,5,8,4,2]
const ID_C='10X98765432'
function validDate(y,m,d){
 if(y<1900||y>2099||m<1||m>12||d<1||d>31)return false
 const dt=new Date(Date.UTC(y,m-1,d))
 return dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d
}
export function validChineseId(raw,strict=true){
 const s=raw.replace(/\s+/g,'').toUpperCase()
 if(s.length===15){
  if(!/^\d{15}$/.test(s)||!ID_PROV.has(s.slice(0,2)))return false
  return validDate(1900+Number(s.slice(6,8)),Number(s.slice(8,10)),Number(s.slice(10,12)))
 }
 if(s.length!==18||!/^\d{17}[\dX]$/.test(s)||!ID_PROV.has(s.slice(0,2)))return false
 if(!validDate(Number(s.slice(6,10)),Number(s.slice(10,12)),Number(s.slice(12,14))))return false
 if(!strict)return true
 let sum=0
 for(let i=0;i<17;i++)sum+=Number(s[i])*ID_W[i]
 return ID_C[sum%11]===s[17]
}
const USCC_CHARS='0123456789ABCDEFGHJKLMNPQRTUWXY'
const USCC_W=[1,3,9,27,19,26,16,17,20,29,25,13,8,24,10,30,28]
export function validUSCC(raw,strict=true){
 const s=raw.replace(/\s+/g,'').toUpperCase()
 if(s.length!==18||/[IOZSV]/.test(s))return false
 if(!/^[1-9ANY][1-9]\d{6}[0-9A-HJ-NPQRTUWXY]{10}$/.test(s))return false
 if(!ID_PROV.has(s.slice(2,4)))return false
 let sum=0
 for(let i=0;i<17;i++){
  const v=USCC_CHARS.indexOf(s[i])
  if(v<0)return false
  sum+=v*USCC_W[i]
 }
 const ok=USCC_CHARS[(31-sum%31)%31]===s[17]
 if(ok)return true
 if(strict)return false
 return /[A-HJ-NPQRTUWXY]/.test(s.slice(8))
}
export function luhn(digits){
 let sum=0,alt=false
 for(let i=digits.length-1;i>=0;i--){
  let n=digits.charCodeAt(i)-48
  if(n<0||n>9)return false
  if(alt){n*=2;if(n>9)n-=9}
  sum+=n;alt=!alt
 }
 return sum%10===0
}
export function validBankCard(raw,strict=true){
 const d=raw.replace(/[\s-]/g,'')
 if(!/^\d{12,25}$/.test(d))return false
 if(!strict)return true
 if(d.length===13&&/^1[4-9]\d{11}$/.test(d))return false
 if(/^(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{4,}$/.test(d))return false
 if(d.length>=13&&d.length<=19)return luhn(d)
 return /^(?:62|4|5[1-5]|3[47]|35)/.test(d)&&d.length<=22
}
export function validIBAN(raw){
 const s=raw.replace(/[\s-]/g,'').toUpperCase()
 if(s.length<15||s.length>34||!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(s))return false
 const moved=s.slice(4)+s.slice(0,4)
 let rem=0
 for(let i=0;i<moved.length;i++){
  const c=moved.charCodeAt(i)
  if(c>=48&&c<=57)rem=(rem*10+c-48)%97
  else{const v=c-55;rem=(rem*100+v)%97}
 }
 return rem===1
}
export function shannonEntropy(s){
 const freq=new Map()
 for(let i=0;i<s.length;i++)freq.set(s[i],(freq.get(s[i])||0)+1)
 let e=0
 for(const n of freq.values()){const p=n/s.length;e-=p*Math.log2(p)}
 return e
}
export function isHashContext(before){
 return /(?:commit|sha-?1?|sha-?256|sha-?512|md5|hash|digest|checksum|etag|rev(?:ision)?|git|tree|blob|parent|object|校验[值码]?|哈希|摘要)\s*[:=#\s(]*$/i.test(before)
}
export function isVersionContext(before){
 return /(?:版本[号]?|ver(?:sion)?|release|build|sdk|api|v)\s*[:=#\s-]*$/i.test(before)
}
const isWordChar=ch=>!!ch&&/[A-Za-z0-9_]/.test(ch)
export class AhoCorasick{
 constructor(entries){
  this.next=[new Map()];this.fail=[0];this.out=[[]]
  for(const [raw,k,via,boundary=false] of entries){
   if(!raw)continue
   let u=0
   for(let i=0;i<raw.length;i++){
    const ch=raw[i]
    let v=this.next[u].get(ch)
    if(v===undefined){v=this.next.length;this.next[u].set(ch,v);this.next.push(new Map());this.fail.push(0);this.out.push([])}
    u=v
   }
   this.out[u].push({len:raw.length,k,via,boundary,asciiStart:isWordChar(raw[0]),asciiEnd:isWordChar(raw[raw.length-1])})
  }
  const q=[]
  for(const v of this.next[0].values())q.push(v)
  for(let h=0;h<q.length;h++){
   const u=q[h]
   for(const [ch,v] of this.next[u]){
    q.push(v)
    let f=this.fail[u]
    while(f&&!this.next[f].has(ch))f=this.fail[f]
    this.fail[v]=this.next[f].get(ch)||0
    if(this.out[this.fail[v]].length)this.out[v].push(...this.out[this.fail[v]])
   }
  }
 }
 search(text){
  const res=[];let u=0
  for(let i=0;i<text.length;i++){
   const ch=text[i]
   while(u&&!this.next[u].has(ch))u=this.fail[u]
   u=this.next[u].get(ch)||0
   const hits=this.out[u]
   for(let j=0;j<hits.length;j++){
    const m=hits[j],a=i-m.len+1,b=i+1
    if(m.boundary){
     if(m.asciiStart&&isWordChar(text[a-1]))continue
     if(m.asciiEnd&&isWordChar(text[b]))continue
    }
    res.push({a,b,k:m.k,via:m.via})
   }
  }
  return res
 }
}
