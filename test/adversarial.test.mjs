import test from 'node:test'
import assert from 'node:assert/strict'
import {zipSync,strToU8} from 'fflate'
import {combine,detect,literalHits} from '../src/rules.mjs'
import {validChineseId,validUSCC,validBankCard,validIBAN,AhoCorasick} from '../src/validators.mjs'
import {expandArchive,MAX_FILE_BYTES,MAX_BATCH_FILES} from '../src/archive.mjs'
import {roundSeals,isRedSealPixel,isBlueSealPixel} from '../src/stamps.mjs'
import {nfcWithMap,decodeLogits,NER_SPECS} from '../src/ner-core.mjs'

test('false positives eliminated across validators & rules',()=>{
 const bad=[
  ['订单流水 123456202599991234 请核对',['tax','id']],
  ['编号 91310115MA1OIZSV12',['tax']],
  ['时间戳 1735461234567 和单号 2026122900012345',['bank','id']],
  ['高峰时段请提前通知，马路施工，金秋十月，陈列展示，高管代表',['person']],
  ['The token was expired and password is required for key features.',['secret']],
  ['commit a18dfd6f59bdba987066550f3db8e61bc8dbe026 hash d41d8cd98f00b204e9800998ecf8427e',['secret']],
  ['软件版本 1.2.3.4 发布于今日',['network']],
  ['Note: please review this section.\nStatus: Approved\nType: Standard',['field']],
  ['ISO-9001-2015 和 UTF-8-BOM 和 SHA-256 和 COVID-19 和 HTTP-200',['code']],
  ['共有3天假期，每年召开一次，第1年，10分钟后',['date']]
 ]
 for(const [txt,kinds] of bad){
  const hits=combine(detect(txt)).filter(h=>kinds.includes(h.k))
  assert.deepEqual(hits,[],txt+' => '+JSON.stringify(hits))
 }
})
test('false negatives recovered (multi-org, email boundaries, minority names, IPv6, ranges, PEM)',()=>{
 const good=[
  ['本合同由A公司与B科技有限公司签订',[['org','A公司'],['org','B科技有限公司']]],
  ['联系邮箱alice@corp.com请查收',[['email','alice@corp.com']]],
  ['Email：alice@corp.io，Phone：+86 138-0013-8000',[['email','alice@corp.io'],['phone','+86 138-0013-8000']]],
  ['阿依古丽·吐尔逊负责签署本协议',[['person','阿依古丽·吐尔逊']]],
  ['由仝卓负责项目交付，由邝明签署',[['person','仝卓'],['person','邝明']]],
  ['服务器地址 2001:0db8:85a3:0000:0000:8a2e:0370:7334 或 fe80::1',[['network','2001:0db8:85a3:0000:0000:8a2e:0370:7334']]],
  ['预算区间 50-80万元，融资 $2.5M',[['money','50-80万元'],['money','$2.5M']]],
  ['-----BEGIN RSA PRIVATE KEY-----\nMIIEpAIBAAKCAQEA\n-----END RSA PRIVATE KEY-----',[['secret','MIIEpAIBAAKCAQEA']]]
 ]
 for(const [txt,exp] of good){
  const hits=combine(detect(txt))
  for(const [k,v] of exp)assert(hits.some(h=>h.k===k&&txt.slice(h.a,h.b).includes(v)),txt+' missing '+k+':'+v)
 }
})
test('ReDoS immunity: 50,000-char pathological input runs under 250ms',()=>{
 const t0=performance.now()
 detect('开户行：'+'A'.repeat(50000))
 assert(performance.now()-t0<250)
})
test('mathematical validators & Aho-Corasick word boundary guard',()=>{
 assert.equal(validChineseId('11010519491231002X',true),true)
 assert.equal(validChineseId('123456202599991234',true),false)
 assert.equal(validUSCC('91350100M000100Y43',true),true)
 assert.equal(validUSCC('91310115MA1OIZSV12',false),false)
 assert.equal(validBankCard('1735461234567',true),false)
 assert.equal(validIBAN('DE89 3704 0044 0532 0130 00'),true)
 assert.equal(validIBAN('DE00 3704 0044 0532 0130 00'),false)
 const ac=new AhoCorasick([['Al','person','全文联动',true],['王晓宁','person','全文联动',true]])
 const hits=ac.search('Always allow Al and 王晓宁 to sign.')
 assert.equal(hits.length,2)
 assert.equal(hits[0].a,13)
 assert.deepEqual(literalHits('Always allow Al',[['Al','person']],true).length,1)
})
test('ZIP archive extraction, nested ZIP, traversal guard, 1GB and 100-file limits',async()=>{
 assert.equal(MAX_FILE_BYTES,1073741824)
 assert.equal(MAX_BATCH_FILES,100)
 const inner=zipSync({'nested.txt':strToU8('联系人：张三')})
 const z=zipSync({'a.txt':strToU8('电话：13812345678'),'sub/inner.zip':inner,'__MACOSX/._a.txt':strToU8('x'),'skip.exe':strToU8('bin')})
 const res=await expandArchive(new File([z],'bundle.zip'),['txt','pdf'],100)
 assert.equal(res.files.length,2)
 assert.equal(res.skipped,1)
 const badZip=zipSync({'../evil.txt':strToU8('pwn')})
 await assert.rejects(()=>expandArchive(new File([badZip],'bad.zip'),['txt'],100),/异常路径/)
})
test('NFC offset mapping, legal BIO transition, and seal color/bounds safety',()=>{
 const nfd='Rene\u0301 Mu\u0308ller'
 const {text,map}=nfcWithMap(nfd)
 assert.equal(text,'René Müller')
 assert.deepEqual(map[3],[3,5])
 // Orphan I-PER (index 5 in bert4ner) must NOT start an entity
 const logits=new Float32Array(3*9)
 logits[1*9+5]=10
 assert.deepEqual(decodeLogits(logits,0,[{id:1,a:0,b:1,start:0,end:1}],NER_SPECS.zh,0,1),[])
 assert.equal(isRedSealPixel(210,40,40),true)
 assert.equal(isRedSealPixel(240,220,195),false)
 assert.equal(isBlueSealPixel(35,70,185),true)
 const img=new Uint8ClampedArray(100*100*4).fill(255)
 assert.deepEqual(roundSeals(img,100,100),[])
})
