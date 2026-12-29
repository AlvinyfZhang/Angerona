import test from 'node:test'
import assert from 'node:assert/strict'
import {combine,detect,headerKind,literalHits} from '../src/rules.mjs'
const cases=[
 ['甲方（采购人）：杭州虚构科技有限公司（以下简称“甲方”）','杭州虚构科技有限公司','org'],
 ['签约双方为北京星河科技有限公司与上海九华服务有限公司。','上海九华服务有限公司','org'],
 ['甲方为北京仁和科技有限公司，乙方为上海积木信息有限公司。','北京仁和科技有限公司','org'],
 ['供应商：Blue Sky Technology Co., Ltd.','Blue Sky Technology Co., Ltd.','org'],
 ['授权代表（签字）：钱小程','钱小程','person'],
 ['张三与李四签署了合同。','李四','person'],
 ['张三与李四签署了合同。','张三','person'],
 ['张三、李四与王五共同完成','王五','person'],
 ['甲 方 ： 张 三','张 三','person'],
 ['原告张三诉被告李四买卖合同纠纷一案。','李四','person'],
 ['地址：广东省深圳市南山区南山路30号B栋1102室','广东省深圳市南山区南山路30号B栋1102室','address'],
 ['住址：浙江省杭州市西湖区文一路15号','浙江省杭州市西湖区文一路15号','address'],
 ['邮箱：user+test@example.test','user+test@example.test','email'],
 ['手机 138 1234 5678','138 1234 5678','phone'],
 ['电话：０１０－８８６６７７８８','０１０－８８６６７７８８','phone'],
 ['信用代码：91310115MA1ABC1234','91310115MA1ABC1234','tax'],
 ['身份证号：110101199001011234','110101199001011234','id'],
 ['护照号码：E12345678','E12345678','id'],
 ['银行账号：6222021100112233445','6222021100112233445','bank'],
 ['开户行：中国建设银行股份有限公司上海分行','中国建设银行股份有限公司上海分行','bank'],
 ['交易总价为人民币 123,456.78 元','123,456.78','money'],
 ['大写：壹拾贰万陆仟捌佰元整','壹拾贰万陆仟捌佰元整','money'],
 ['价格为USD 5,500','5,500','money'],
 ['违约金为未付金额的千分之三','千分之三','ratio'],
 ['年利率为5.5%','5.5%','ratio'],
 ['项目名称：春雨增量服务（二期）','春雨增量服务（二期）','project'],
 ['付款条件：签约后15个工作日内支付30%。','签约后15个工作日内支付30%','business'],
 ['服务范围：交付接口标准和系统源代码。','交付接口标准和系统源代码','business'],
 ['甲方应当在30日内付款','30日内','date'],
 ['合同截止到2027年3月26日。','2027年3月26日','date'],
 ['合同编号：HT-2026-456','HT-2026-456','code'],
 ['案号：（2025）京0105民初2023号','（2025）京0105民初2023号','code'],
 ['API Key: sk-proj-sample0012389mock','sk-proj-sample0012389mock','secret'],
 ['{"api_key": "mock with spaces 123"}','mock with spaces 123','secret'],
 ['Authorization: Bearer testingABC65433','testingABC65433','secret'],
 ['数据库密码=Demo_12345678!','Demo_12345678!','secret'],
 ['内网地址 192.168.2.23:8080','192.168.2.23:8080','network'],
 ['https://example.invalid/project?q=test','https://example.invalid/project?q=test','network']
]
for(const [text,value,k] of cases)test(k+' / '+text,()=>{
 assert(combine(detect(text)).some(h=>h.k===k&&text.slice(h.a,h.b).includes(value)))
})
test('normal contract wording',()=>{
 for(const t of ['双方应遵守保密义务，如有未尽事项，由双方协商解决。','甲方同意委托乙方提供软件技术服务。','二、费用与结算','银行账号','以下无正文','本协议一式两份，双方各执一份。'])assert.deepEqual(detect(t),[],t)
})
test('literal values are not regular expressions',()=>{
 assert.equal(literalHits('. *abc abc .*',[['.*','custom']]).length,1)
})
test('table headers',()=>{
 assert.equal(headerKind('金额（元）'),'money')
 assert.equal(headerKind('客户名称'),'org')
 assert.equal(headerKind('报价（含税，元）'),'money')
 assert.equal(headerKind('联系人'),'person')
})
test('overlapping sensitive ranges keep their union',()=>{
 assert.deepEqual(combine([{k:'person',a:1,b:5},{k:'org',a:2,b:6}]).map(h=>[h.a,h.b]),[[1,6]])
})
