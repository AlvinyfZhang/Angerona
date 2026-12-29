import {internationalField,internationalHits} from './international.mjs'
import {AhoCorasick,isHashContext,isVersionContext,shannonEntropy,validBankCard,validChineseId,validUSCC} from './validators.mjs'
export const categories = {
  person:'姓名', org:'单位与机构', address:'地址与地名', phone:'电话与社交账号', email:'电子邮箱',
  id:'证件与个人编号', tax:'税号与信用代码', bank:'金融账户与开户行', money:'金额与报价',
  ratio:'比例与税率', code:'合同与案件编号', project:'项目与产品', date:'日期与期限',
  business:'商务与法律条款', secret:'密钥与口令', network:'网址与网络地址', stamp:'疑似印章', qr:'二维码',
  custom:'自定义内容', manual:'手动遮盖', uncertain:'待复核文字', field:'其他字段'
}
export const shortNames = {person:'姓名',org:'单位',address:'地址',phone:'电话',email:'邮箱',id:'证件',tax:'税号',bank:'账户',money:'金额',ratio:'比例',code:'编号',project:'项目',date:'日期',business:'条款',secret:'密钥',network:'网址',custom:'隐藏'}
const weights = {uncertain:10,field:15,custom:120,secret:110,email:105,tax:99,id:100,phone:92,bank:91,money:90,code:89,project:87,org:84,person:83,ratio:81,address:75,network:74,business:73,date:70}
const nameLabel = '法定代表人|法人代表|法人姓名|法定代表|联系人员|紧急联系人|项目联系人|联系人|联络人|自然人|经办人|委托代理人|授权代理人|授权代表|公司代表|甲方代表|乙方代表|签署代表|签约代表|负责人|代表人|项目经理|收件人|收货人|收款人|申请人|签名人|签字人|签字|签名|姓名|甲方姓名|乙方姓名|代理人|产权人|保证人|借款人|担保人|见证人|受托人|委托人|审阅人|员工|顾问|承办律师|律师|法人|出借人|承租人|出租人|卖方|买方|被告|原告|被申请人|证人|授权人|签订人|被授权人|汇款人|收款户名|户名|代表|撰写人|经手人|审核人|审批人|记录人|主持人|主讲人|客户经理|对接人|服务人员|技术支持人|经理|总监|抄送|收件|发件人'
const orgLabel = '单位名称|企业名称|公司名称|客户名称|机构名称|客户单位|签约单位|合作单位|采购单位|招标单位|收款单位|汇款单位|服务单位|供应商名称|单位全称|开票名称|发票抬头|开户名称|开户单位|单位|公司|机构|客户|合作伙伴|供应商|承包单位|承办单位|所属单位|工作单位'
const partyLabel = '甲方|乙方|丙方|丁方|戊方|甲方单位|乙方单位|合作方|服务方|需求方|委托方|受托方|采购方|供货方|供应方|承接方|承包方|发包方|承揽方|保证方|甲方名称|乙方名称|授权方|被授权方|接收方|披露方|投资方|出资方|买受人|出卖人|许可方|被许可方|甲\s*方|乙\s*方|丙\s*方|出租方|承租方'
const addressLabel = '地址|住址|住所地|所在地|住所|通讯地址|联系地址|办公地点|联系地点|注册地|住 所|地址及电话|公司地址|注册地址|项目地点|户籍地|常住地|营业场所|办公地址|送达地|送货地|服务地点|交付地点|居住地|签约地点|签订地点|仲裁地点|履行地点|办公地|受理法院|管辖法院|邮寄地址|收件地址|送达地址|地址信息|户籍地址'
const moneyLabel = '含税总价|不含税价|合同总额|合同金额|总金额|金额|人民币|价款|服务费|费用|价格|底价|定价|原价|保证金|合同价|付款额|预付款|尾款|首付款|首付|总价款|总价|单价|报价|成本|薪资|月薪|年薪|合计|大写|小写|总计|押金|租金|预算|佣金|折后价|律师费|赔偿金|违约金|计费标准|报酬|含税价|税额|付款金额|采购价|应付金额|保底金额|成交价'
const codeLabel = '合同|协议|订单|项目|招标|标书|采购|投标|采购订单|业务|发票|客户|受理|备案|标的|文件|涉案|案件|服务|登记|商标|专利|交易|许可证|案卷|产品|单据|报价单|合作|流水|立项|登记证|授权书|意向书|备忘录|软著|公告|招投标|采购单|文书|授权|保单'
const projectLabel = '项目名称|项目代号|项目简称|工程名称|标的名称|产品名称|产品型号|产品代号|产品规格|项目全称|服务名称|合作项目|方案名称|服务项目|采购内容|采购项目|投标项目|项目代称|客户代号|内部代号|软件名称|系统名称|标段名称|标的物|交易标的|合同标的|会议主题|项目名|项目|代号|秘密点|客户名单|产品名|项目组|商标名称'
const businessLabel = '付款条件|付款方式|付款节点|付款安排|付款周期|结算方式|结算周期|结算条件|支付条件|支付方式|分成方案|分成方式|优惠政策|报价明细|定价策略|交货条件|交付方式|交付期限|交付日期|交付时间|交付内容|交付成果|采购数量|采购单价|供货量|订单量|交易条件|履约期限|独家条款|保密范围|服务范围|验收标准|技术参数|技术方案|客户需求|核心技术|商业秘密|违约责任|竞业限制|争议解决|管辖约定|知识产权归属|赔偿上限|责任上限|服务级别|实施计划|合作内容|合作范围|付款计划|保密事项|折扣政策|客户清单|服务标准|服务内容|服务承诺|项目目标|会议决定|会议纪要|决议事项|谈判底线|交货期|账期|SLA|KPI'
const places = '北京市|上海市|天津市|重庆市|香港特别行政区|澳门特别行政区|内蒙古自治区|广西壮族自治区|西藏自治区|宁夏回族自治区|新疆维吾尔自治区|[一-龥]{2,4}省|[一-龥]{2,5}市'
const orgEnd = '有限责任公司|股份有限公司|集团有限公司|有限公司|股份公司|总公司|分公司|分行|支行|合作社|合伙企业|律师事务所|会计师事务所|事务所|集团|公司|有限合伙|研究院|研究所|人民政府|人民法院|仲裁委员会|基金会|协会|商会|委员会|大学|学院|学校|中学|小学|医院|工作室|营业部|办事处|实验室|事务中心|合作中心|服务中心|科技中心|出版社|设计院|管理局|分局|银行'
const orgEndRE = new RegExp('(?:'+orgEnd+')(?:[（(](?:有限合伙|普通合伙|特殊普通合伙)[)）])?$')
const surname = '赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜戚谢邹喻柏窦章苏潘葛范彭郎鲁韦马苗方俞任袁柳鲍史唐费廉岑薛雷贺倪汤滕殷罗毕郝安常傅卞齐康伍余顾孟黄穆萧尹姚邵汪祁毛禹狄米贝臧明计伏成戴谈宋茅庞熊纪舒屈项祝董梁杜阮蓝闵席季麻强贾路娄江郭梅盛林刁钟徐邱高夏蔡田胡凌霍虞万支柯管卢莫经房裘缪解应宗丁宣邓单杭洪包诸左石崔龚程邢裴陆荣翁荀甄封芮储靳邴糜松井段富巫乌焦巴弓牧车侯宓全班宁仇栾暴甘厉戎祖武符刘景詹束龙叶黎乔苍双闻莘党翟谭贡劳逄姬申冉宰郦雍牛边扈燕温庄晏瞿茹阎慕连向古易廖耿满匡国文寇广聂晁勾敖冷辛简饶曾沙关游权盖益桓公岳帅欧肖涂卓佘赖覃阚兰查代付童展迟占于仝邝冼'
const nameVerbStop = '(?!负责|签署|签字|签订|出席|代表|担任|出任|接收|联系|代为|委托|同意|交付|出具|收取|参加|签收|应当|将于|审核|审批|确认|验收|处理|执行|完成|共同)'
const knownName = String.raw`(?:欧阳|司马|上官|诸葛|夏侯|皇甫|令狐|慕容|尉迟|[${surname}])(?:${nameVerbStop}[\u3400-\u9fff]){1,2}`
const minorityName = new RegExp('(?:(?![由与和及给向为请])[\\u3400-\\u9fff]){2,6}[·•](?:'+nameVerbStop+'[\\u3400-\\u9fff]){2,6}(?:[·•](?:'+nameVerbStop+'[\\u3400-\\u9fff]){2,6})?','g')
const personRE = new RegExp('^(?:'+knownName+'|[\\u3400-\\u9fff]{2,6}[·•][\\u3400-\\u9fff]{2,6})$')
const noNames = /^(?:方同意|方应当|方负责|方履行|方需|方提供|方代表|方签|方应|方法|方式|方案|方面|方向|方针|方便|方位|方可|年月|时间|交费|费用|约束|价款|双方|章程|项目|服务|公司|负责|约定|代表|合作|有关|根据|联系|个人|本合同|本协议|支付|应当|签署|委托|授权|合同|收到|采购|发票|年|信息|地址|名称|身份|电话|乙方|甲方|丙方|日期|履行|盖章|签字|签名|金额|中国|人民|单位|姓名|法人|付款|承担|人员|提供|本次|各自|共同|签约|签订|完成|交付|如下|法定|以下|本项目|他人|同意|有权|可以|必须|义务|不得|需要|内容|进行|不应|保证|变更|本人|万元|管理|要求|开始|确认|马路|马上|马达|金秋|金融|金属|金色|高峰|高管|高清|高价|高端|高额|高新|高度|高校|高铁|陈列|陈旧|陈述|周密|周期|周边|周围|周末|周全|周到|长安|长期|长远|长度|长江|白纸|白色|白酒|黄金|黄河|安全|安排|安装|严格|严禁|严重|严密|华东|华南|华北|华中|全部|全面|全程|全国|全球|全额|全力|文明|文化|文件|文本|文字|文章|明确|明显|明白|明细|清楚|清晰|清单|清理|清算|统一|统计|通知|通过|通常|通讯|通信|通道|顺利|顺延|重点|重要|重新|重复|重大|重视|重组|集中|集团|集体|集成|集合|海洋|海关|海外|海量|至|为|与|按|向|由|应|须|后|于|经|的|将|需|有|及|或|等|和|就|未|可|如|对|在|以|系|所|但|若|仅|是|不|并|请|方为|单位名称)/
const ws = '[\\s_·.：:（）、()=—-]{0,12}'
export function normalize(s) {
  return s.replace(/[！-～]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248)).replace(/[\u200b-\u200d\ufeff\u00a0\u3000]/g,' ')
}
const headers = [
 ['person',nameLabel+'|名字|name|contact person|representative|联系人姓名|收款姓名|参会人|人员姓名|参会人员|与会人员|出席人员'],
 ['party',partyLabel+'|party [abcd]|委托人|受托人|原告|被告|买方|卖方|户名|收款人|客户姓名'],
 ['org',orgLabel+'|organization|company|client|vendor|company name|名称及地址|供应商全称|开发商'],
 ['address',addressLabel+'|address|location|住 所 地|邮编|邮政编码|联系住址'],
 ['money',moneyLabel+'|amount|total|price|fee|cost|contract value|含税金额|报价金额|合同总价|总费用|金额小写'],
 ['code','(?:'+codeLabel+')(?:号码|编号|编码|号|代码|文号|id)|案号|文号|编号|流水号|合同no\\.?|contract (?:no\\.?|id|number)|统一编号|备案号'],
 ['id','身份证(?:件)?(?:号|号码)?|护照(?:号码|号)?|证件(?:号码|号)?|社保号|学号|工号|员工编号|银行卡持有人身份证|证照号|证件编码|证件信息|passport|id no\\.?|ssn|驾驶证号|不动产权证号|车牌(?:号)?|手机号后四位|出生日期|民族|病历号'],
 ['bank','银行账号|收款账号|账号|帐号|账户|开户行|开户银行|卡号|银行账户|银行卡(?:号)?|收款账户|基本账户|账号信息|开户行名称|开户银行名称|开户账号|支付账号|银行名称|开户行行号|联行号|收款银行|account(?: number)?|iban|swift|bic|支付宝(?:账号)?'],
 ['tax','纳税人识别号|税务登记号|税号|社会信用代码|统一社会信用代码|营业执照号|组织机构代码|注册号|企业信用代码|信用代码|vat(?: id)?|tax id'],
 ['phone','联系方式|联系电话|电话|手机|移动电话|手机号|电话号码|手机号码|联系手机|座机|传真|联系号码|微信号?|QQ号?|phone|tel|mobile|fax|wechat'],
 ['email','邮箱|电子邮件|邮件地址|电子信箱|电子邮箱|e-?mail'],
 ['date','日期|签约日期|到期日|有效期|授权期限|服务期|服务期限|期限|起止时间|时间|date|会议时间|交付日期|合同期限|合作期限'],
 ['ratio','比例|折扣|税率|费率|分成比例|利率|百分比|折扣率|扣点|分润比例|佣金率'],
 ['project',projectLabel+'|project(?: name)?|client id|品名|货物名称'],
 ['business',businessLabel+'|数量|采购量|技术指标|规格型号|型号'],
 ['secret','(?:api|access|secret|private|app|client|auth)[-_ ]?(?:id|key|secret|token)|密码|口令|密钥|秘钥|令牌|token|password|key|凭证|访问密钥|授权码|验证码']
].map(([k,pattern])=>[k,new RegExp('^(?:'+pattern+')$','i')])
export function headerKind(s) {
 const key=normalize(s).trim().replace(/\s*\((?:(?:人民[币幣])?[元万千美加欧日币圆含不税率%]+|RMB|USD|CNY)(?:[,，/]?[^)]{0,8})?\)\s*$/i,'').replace(/^\*|[\s:]+$/g,'').replace(/\s*[（(](?:人民币|元|万元|元\/[^)]{1,5}|含税|不含税|盖章|签字|大写|小写|%|元人民币|必填)[)）]$/,'').replace(/(?<=[一-龥])\s+(?=[一-龥])/g,'')
 if(key.length>32)return
 return headers.find(([,re])=>re.test(key))?.[0]||internationalField(key)
}
const rx=(pattern,flags='gi')=>new RegExp(pattern,flags)
const labelTail = '(?=\\s*(?:[，,；;。!！、|/（(）)\\t]|$|(?:电话|手机|住址|签字|联系人|地址|日期|邮箱|身份证|法定代表人|授权代表|甲方|乙方|开户行|账号|邮编|职务|姓名|传真|税号|签名|联系方式|统一社会信用代码)\\s*[:：]?))'
const fieldValue='([^|\\t；;。!！\\n，,]{1,84}?)'+labelTail
const stdCodeStop=/^(?:ISO|UTF|SHA|MD|COVID|HTTP|HTTPS|TLS|SSL|RFC|IEC|IEEE|HTML|CSS|PCI|AES|RSA|ECDSA|ED25519|GB|GBT|SQL|XML|JSON|PDF|PNG|JPEG|GIF|SVG|ASCII|UNICODE|X86|ARM|WIN|MAC|OS|CPU|GPU|API|SDK|JDK|NODE|TCP|UDP|DNS|BGP|IP|IPV)[-_]\d/i
const rules = []
function add(k,re,g=0,check=null){ rules.push([k,typeof re==='string'?rx(re):re,g,check]) }
add('secret', /\b(?:sk-(?:proj-|svcacct-|ant-)?[a-z\d_-]{8,}|(?:AKIA|ASIA)[A-Z\d]{16}|LTAI[a-z\d]{12,}|AIza[\w-]{24,}|github_pat_[\w-]{16,}|gh[pousr]_[\w-]{12,}|glpat-[\w-]{10,}|xox[baprs]-[a-z\d-]{10,}|(?:pk|sk)_(?:live|test)_[a-z\d]{10,}|eyJ[\w-]{6,}\.[\w-]{4,}\.[\w-]{3,}|AKID[\w-]{12,}|hf_[a-z\d]{15,})/gi)
add('secret', /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]{1,8192}?-----END [A-Z0-9 ]*PRIVATE KEY-----/g)
add('secret', /(?:(?<![a-z\d])(?:[a-z\d]{1,18}[_.-])?(?:api[\s_.-]?(?:key|token|secret)|access[\s_.-]?(?:key(?:[_.-]?(?:id|secret))?|token)|private[\s_.-]?key|auth[\s_.-]?token|refresh[\s_.-]?token|session[\s_.-]?id|app[\s_.-]?(?:secret|key|id)|client[\s_.-]?(?:secret|id)|secret(?:[_.-]?key)?|password|passwd|pwd|token|authorization)|秘钥|密钥|口令|密码|授权码|验证码|令牌|访问凭证|私钥)\s*["']?\s*(?:[:=]|为|是)\s*(?:(?:basic|bearer|token)\s+)?["']?([^\s'"，。；;,、|<>\]}）)]{2,240})/gi,1)
add('secret',/(?:password|pwd|secret|token|密码|密钥|api[ _-]?key)["']?\s*[:=]\s*["']([^"'\n]{1,300})["']/gi,1)
add('secret',/\b(?:[a-f\d]{32}|[a-f\d]{40}|[a-f\d]{64})\b/gi,0,(v,a,s)=>!isHashContext(s.slice(Math.max(0,a-32),a))&&shannonEntropy(v)>=3.35&&/(?:key|token|secret|pass|auth|bearer|cred|密钥|口令|令牌|密码)/i.test(s.slice(Math.max(0,a-48),a)))
add('network', /(?:https?|s?ftp|mongodb(?:\+srv)?|postgres(?:ql)?|mysql|redis|ssh):\/\/[^\s<>"'，。；、）)\u3400-\u9fff]+|\bwww\.[a-z0-9.-]+(?:\/[^\s，。；、）)]*)?/gi)
add('network', /(?<![\w.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?::\d{2,5})?(?![\w.])|\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b/gi,0,(v,a,s)=>!isVersionContext(s.slice(Math.max(0,a-24),a)))
add('network', /(?<![\w:])(?:(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}|(?:[0-9a-f]{1,4}:){1,7}:|:(?::[0-9a-f]{1,4}){1,7}|(?:[0-9a-f]{1,4}:){1,6}:[0-9a-f]{1,4}|(?:[0-9a-f]{1,4}:){1,5}(?::[0-9a-f]{1,4}){1,2}|(?:[0-9a-f]{1,4}:){1,4}(?::[0-9a-f]{1,4}){1,3}|(?:[0-9a-f]{1,4}:){1,3}(?::[0-9a-f]{1,4}){1,4})(?![\w:])/gi)
add('email', /(?<![a-z0-9.!#$%&'*+\/=?^_`{|}~-])[a-z0-9.!#$%&'*+\/=?^_`{|}~-]{1,64}\s*@\s*[a-z0-9-]+(?:\s*\.\s*[a-z0-9-]+)*\s*\.\s*[a-z]{2,22}(?![a-z0-9-])/gi)
add('id', /(?<!\d)[1-9]\d{5}\s*(?:(?:18|19|20)\d{2}\s*[01]\d[0-3]\d\s*\d{3}[\dXx]|\d{2}\s*[01]\d[0-3]\d\s*\d{3})(?!\d)/g,0,(v,a,s)=>validChineseId(v,!(/(?:身份证|证件|居民|公民|ID|护照)/i.test(s.slice(Math.max(0,a-18),a)))))
add('id', /(?:身份证(?:号码?|件号)?|证件号码?|护照号码?|社保号|工号|学号|驾驶证号|员工编号|通行证号|车牌号?|病历号|不动产权证号|passport(?: no\.?)?|ID number|SSN)\s*[:=为是]?\s*([A-Z\d\u3400-\u9fff][A-Z\d*-]{3,34})/gi,1)
add('id', /[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼使领][A-Z][A-Z0-9]{4,5}[A-Z0-9挂学警港澳]/g)
add('tax', /(?<![A-Z\d])[1-9ANY][0-9A-HJ-NPQRTUWXY]\d{6}[0-9A-HJ-NPQRTUWXY]{10}(?![A-Z\d])/gi,0,(v,a,s)=>validUSCC(v,!(/(?:税号|信用代码|纳税人|统一社会|营业执照|注册号|tax|vat)/i.test(s.slice(Math.max(0,a-20),a)))))
add('tax', /(?:税号|信用代码|组织机构代码|纳税人识别号|营业执照号|工商注册号|税务登记号|tax id|vat id)\s*[:=为是]?\s*([a-z\d-]{6,28})/gi,1,(v)=>!/[IOZSV]/i.test(v)||v.length!==18)
add('phone', /(?<!\d)(?:\+?86[ -]?)?1[3-9]\d[ -]?\d{4}[ -]?\d{4}(?!\d)|(?<!\d)(?:\+?86[ -]?)?\(?0\d{2,3}\)?[ —-]?\d{7,8}(?:[-转]\d{1,6})?(?!\d)|(?<!\d)(?:400|800)[ -]?\d{3}[ -]?\d{4}(?!\d)/g)
add('phone', /(?:手机(?:号码?)?|电话|传真|联系号码|联系方式|座机|热线|mobile|tel|fax|phone|微信号?|wechat|qq号?)\s*[:=为是]?\s*([+\d(][\d() +转#-]{4,26}\d|[a-zA-Z][\w.-]{3,35})/gi,1)
add('phone', /\+\d{1,3}[ -]?(?:\(\d{2,4}\)|\d{2,4})[ -]?\d{3,4}[ -]?\d{3,5}(?!\d)/g)
add('bank', /(?:账[号户]|帐号|银行卡号?|卡号|联行号|行号|支付宝账号|收款码|IBAN|SWIFT(?: CODE)?|account(?: number)?)\s*[:=为是]?\s*([a-z\d][a-z\d -]{4,40}[a-z\d])/gi,1)
add('bank', /(?<![a-z\d])\d(?:[ -]?\d){11,24}(?![a-z\d])/gi,0,(v,a,s)=>validBankCard(v,!(/(?:账[号户]|帐号|卡号|银行|收款|汇款|联行|account)/i.test(s.slice(Math.max(0,a-20),a)))))
add('bank', '(?:开户行|开户银行|开户银行名称|收款银行|账户名称|账户名|收款户名|开户名|户名)\\s*[:=为是]\\s*'+fieldValue,1)
add('code','(?:(?:'+codeLabel+')(?:编码|编号|号(?:码)?|代码|ID|文号|NO\\.?)|案号|编号|单号|合同编码|流水号|contract\\s*(?:no\\.?|id|number)|ref\\.?|No\\.)\\s*[:#为是-]?\\s*([A-Z0-9一-龥()【】〔〕\\[\\]][A-Z0-9/_.—–()一-龥【】〔〕\\[\\]-]{1,55})',1)
add('code', /(?:\(|〔|【|\[)(?:19|20)\d\d[】〕\])][\u3400-\u9fff\d]{2,16}号|\b[A-Z]{2,10}(?:[-_/][A-Z0-9]{1,16}){1,5}\b/g,0,(v)=>/(?:^[(〔【\[]|\d)/.test(v)&&!stdCodeStop.test(v))
add('code', /(?:专利号|登记号|许可证号|备案号|发票号码?|文号|商标注册号)\s*[:为]?\s*([^\s，。；;,|]{3,50})/g,1)
const number='[+-]?(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?'
const moneyUnit='(?:万亿|千万|百万|十万|百|千|万|亿|[kKwWmMbB])?(?:人民币|美元|美金|欧元|英镑|港元|港币|日元|元|圆|块钱)'
add('money','(?:人民币|￥|¥|CNY|RMB|USD|EUR|GBP|HKD|JPY|港币|美元|美金|欧元|英镑|总计|合计|[$£€])\\s*[:(]?\\s*'+number+'(?:\\s*[-~至]\\s*'+number+')?\\s*(?:[百千万亿kKwWmMbB]{0,2}(?:元|圆)?(?:整)?)')
add('money',number+'(?:\\s*[-~至]\\s*'+number+')?\\s*'+moneyUnit+'(?:整|钱)?')
add('money','(?:'+moneyLabel+')\\s*(?:\\([^)]{1,18}\\))?\\s*[:=为是约达]?\\s*('+number+'(?:\\s*[-~至]\\s*'+number+')?(?:[万亿千kKwWmMbB])?)',1)
add('money', /[零〇一二三四五六七八九十拾百佰千仟万萬亿億壹贰貳叁參肆伍陆陸柒捌玖两]+(?:美|欧|港|日)?[元圆圓](?:[零〇壹贰叁肆伍陆柒捌玖一二三四五六七八九]角)?(?:[零〇壹贰叁肆伍陆柒捌玖一二三四五六七八九]{1,2}分)?[整正]?/g)
add('ratio', /(?:\d+(?:\.\d+)?\s*[%‰](?:\s*[-~至]\s*\d+(?:\.\d+)?[%‰])?|(?:百分之|千分之|万分之)[零〇一二三四五六七八九十百千点两壹贰叁肆伍陆柒捌玖拾\d.]+|[一二三四五六七八九\d](?:[一二三四五六七八九\d]|\.\d)?折)/g)
add('date', /(?:19|20)\d{2}\s*(?:年|[.\/-])\s*\d{1,2}(?:\s*(?:月|[.\/-])\s*\d{1,2}\s*(?:日|号)?)?月?|[二零〇一两三四五六七八九]{4}年[零〇一二三四五六七八九十]{1,3}月(?:[零〇一二三四五六七八九十]{1,3}日)?/g)
add('date', /(?:\d+(?:\.\d+)?|[一二三四五六七八九十百两壹贰叁肆伍陆柒捌玖拾]+)\s*个?\s*(?:工作日|自然日|日历日|个月|日内|天内|日后|月内|月后|年期|年内|周内)(?![月日])/g)
add('date', /(?:期限|有效期|服务期|账期|交付期|履约期|质保期|保修期|免租期|宽限期|合同期)\s*[:=为]?\s*((?:\d+(?:\.\d+)?|[一二三四五六七八九十百两]+)\s*个?\s*(?:天|日|周|月|年|小时|分钟|年度))/g,1)
add('address','(?:'+addressLabel+'|地址及邮编|居住地址|通信地址|联系住址|地址和电话|address|location)\\s*[:=为是]\\s*([^;；|。\\t\\n]{2,110}?)(?=\\s*(?:(?:[，, ]?\\s*)(?:电话|手机|邮编|传真|联系人|代表|地址|邮箱|乙方|甲方|开户行|法定代表人|统一社会信用代码|身份证|联系方式)\\s*[:：]?|[;；|。\\t]|$))',1)
add('address','(?:'+places+')[一-龥a-z0-9()#-]{1,38}?(?:街道|大街|路|街|巷|弄|乡|镇|村|大道|工业园|科技园|小区|广场|大厦)[一-龥a-z0-9()#-]{0,30}?(?:号楼|号|室|栋|幢|单元|楼|层|座|区)(?:[一-龥a-z0-9#-]{1,18}?(?:号|室|栋|幢|单元|楼|层|座|区))*')
add('address', /(?:住在|住址为|位于|坐落于|住所地为|户籍地为|居住于|住)([\u3400-\u9fff\da-zA-Z#()-]{2,54}?(?:路|街|巷|道|号|镇|村|小区|大厦)[\u3400-\u9fff\da-zA-Z#()-]{0,30})/g,1)
add('project','(?:'+projectLabel+'|project(?: name)?)\\s*[:=为]\\s*'+fieldValue,1)
add('project', /[「“《【]([^「」“”《》【】\n]{2,55}(?:项目|工程|平台|系统|计划|产品|服务方案))[」”》】]/g,1)
add('business','(?:'+businessLabel+')\\s*[:=]\\s*([^。|;；\\t]{2,220})',1)
add('business', /(?:每月|首批|采购|交付|供应|供货|年产量|合计|不少于|共计|订购|购买)\s*([\d,.]+\s*(?:套|台|吨|人次|件|个|份|箱|席位|户|支|张|人日|人月|平方米|公斤|万元|万件))/g,1)
add('org','(?:'+orgLabel+'|'+partyLabel+')(?:\\([^)]{1,15}\\))?\\s*[:=]\\s*'+fieldValue,1)
add('org', /(?:company|vendor|party [a-z]|client|organization|customer|employer)\s*[:=]\s*([^;|\t，。；\n]{2,90})/gi,1)
add('org', /\b(?:[A-Z][\w&.-]{0,24}(?:,\s*|\s+)){1,8}(?:Co\.?,?\s*)?(?:Limited|Ltd\.?|Inc\.?|LLC|Corp\.?|Corporation|LLP|GmbH|PLC|Pte\.? Ltd\.?)(?![a-z])/g)
add('person','(?:'+nameLabel+')(?:\\([^)]{1,10}\\))?'+ws+'(?:为|是)?\\s*([一-龥](?:[·• ]?[一-龥]){1,7}?)'+labelTail,1)
add('person', minorityName)
add('person','(?:^|[由与及和向请为给、，,;；：:（(\\s])('+knownName+')(?:先生|女士|律师|总经理|经理|主任|总监|博士|老师|教授|负责|签署|签字|签订|出席|代表|担任|出任|接收|联系|代为|委托|同意|交付|出具|收取|参加|[向与和及将于在对已把为])',1)
add('person','('+knownName+')(?=先生|女士|律师|经理|总监|老师|教授|签收|负责本|签署|签订|出席|参加|应当|将于|收取|出任|委托|负责交付)',1)
add('person', /(?:name|contact(?: person)?|signed by|representative|mr\.?|ms\.?|mrs\.?|联系人|姓名|代表人)\s*[:=]?\s*([A-Z][a-zA-Z'-]{1,20}(?: +[A-Z][a-zA-Z'-]{1,20}){0,4})/gi,1)
add('person','(?:原告|被告|申请人|被申请人|上诉人|被上诉人|委托代理人|委托人|受托人|出借人|借款人|自然人|授权代表|由|经办人)[: ]*('+knownName+'?)(?=诉|买卖|借贷|纠纷|签字|签订|签署|与|和|共同|于|负责|代理|出席|$|[，,。;；、])',1)
add('person','(?:^|[，,、:与和及])('+knownName+'?)(?=[、]|共同(?:完成|负责|签署|出席|履行))',1)
add('address',/(?:邮编|邮政编码|邮递区号)\s*[:为]?\s*(\d{6})(?!\d)/g,1)
add('org',/(?:甲\s*方|乙\s*方|丙\s*方|丁\s*方|委托方|采购方|服务方)(?:\s*\([^)]{1,20}\))?\s*[:=]\s*([一-龥](?:\s+[一-龥]){1,5})(?=\s*(?:[；，。;,$(]|$))/g,1)
add('org',/([\u3400-\u9fffA-Za-z]{2,24}\([\u3400-\u9fffA-Za-z]{1,12}\)[\u3400-\u9fffA-Za-z]{0,20}?(?:有限责任公司|股份有限公司|有限公司|分公司|事务所|合伙企业|研究院|银行))/g,1)
add('secret',/(?:用户名|账号名|登录名|用户名及口令|access code|username|login)\s*[:=]\s*["']?([^"' ,;，；。\t\n]{2,100})/gi,1)
add('secret',/\b(?:Basic|Bearer)\s+([a-zA-Z\d._~+\/=:-]{6,})/gi,1)
add('id',/(?:证件|护照|执照|社保|证书|员工|学籍|会员)(?:号码|号|编号|编码)\s*[:为]?\s*([a-zA-Z0-9-]{4,36})/g,1)
add('project',/(?:项目名称|项目代号|合作项目|服务项目|产品名称|项目简称|标的名称|方案名称|产品型号)\s*[:=为]\s*([^\n\t;；。|，,]{1,80})/g,1)
add('business',/(?:保密信息包括|核心技术包括|付款条件为|服务范围包括|付款方式为|客户名单包括|技术参数为|知识产权归属为|价格底线为|验收标准为|保密范围包括)\s*[:]?\s*([^\n\t;；。|]{2,160})/g,1)
add('ratio',/(?:分成比例|分账比例|分配比例|分成|出资比例|股权比例)\s*[:为]?\s*(\d+(?:\.\d+)?\s*:\s*\d+(?:\.\d+)?)/g,1)
add('person','(?:甲方|乙方|丙方|签字人|联系人|代表人)\\s*(?:为|是)\\s*('+knownName+')'+labelTail,1)
add('money',/(?:人民币[（(]?(?:大写|小写)?[)）]?|金额(?:大写|小写)?|报价|总价)\s*[:为]?\s*([壹贰貳叁參肆伍陆陸柒捌玖拾佰仟萬亿億零一二三四五六七八九十百千万两]{1,28}万(?:元)?整?)/g,1)
add('date',/(?:截至|截止到?|自|于|至|签约时间|签署时间|签订日期|签署日期|会议时间)\s*[:为]?\s*((?:19|20)\d{2}[01]\d[0-3]\d|\d{1,2}月\d{1,2}[日号])/g,1)
add('code',/(?:合同编号|项目编号|合同号|项目号|订单号|协议编号|协议号|合同编码|文件编号|案号|授权编号)\s*[:=#为]\s*([A-Z\d\u3400-\u9fff()【】〔〕\[\]_.\/-]{1,50}(?:[ -]+[A-Z\d_-]+){1,6})/gi,1)
const orgMatcher=rx('(?:[A-Za-z0-9一-龥·&()]{1,42}?)(?:'+orgEnd+')(?:\\((?:普通合伙|有限合伙|特殊普通合伙)\\))?')
const orgPrefix=/^.*(?:签约主体|提交至|提交|支付至|签订本|委托给|委托方|受托方|委托|供职于|隶属于|交付给|下称|以下简称|本合同由|甲方|乙方|丙方|现与|签订方|合作方|供应商|本协议由|及其|就职于|签至|收款人|签署方|签订于|本项目由|投保于|任职于|任职|起诉|被告|原告|发包人|承包人|合作伙伴|支付给|采购自|同时向|交给|出具给|代表|账户名称|转账至|通知|授权给|授权|签署于|提供给|服务于|甲方为|乙方为|丙方为|签署人是|受托方为|委托方为|名称为|与|向|由)(?=[一-龥a-zA-Z0-9]{1,})/
const orgEndOnly=new RegExp('^(?:'+orgEnd+')$')
const invalidOrg=/^(?:本|贵|该|本地|分|子|本集团|关联|其|总|集团|对方|本次|其他|任何|我方|双方|甲方|乙方|丙方|所属|分支|第三方|甲乙双方|合作|承办|授权|所在|服务|下属|我|贵方|目标|相关|项目)(?:单位|机构|公司|集团|企业|银行|支行|分公司|有限公司)$/
const cleanParty=/^(?:甲方|乙方|丙方|丁方|本公司|双方|委托方|受托方|服务方|供应商|客户|采购方|买方|卖方|以下简称|盖章|签字|签名|签章|签字盖章|签字或盖章|签署|加盖公章|授权代表|公章|盖公章|单位|公司|法人|地址|姓名|法定代表人|签订日期|年月日|自然人|不适用|无|待定|空白|代表|签约方|联系人|联系电话|电话|开户行|身份证号|甲|乙|丙|空|同上|签名或盖章)$/
function plausible(k,v){
 if(!v||v.length<1||cleanParty.test(v.replace(/[() _-]/g,''))||/^[\s_./*·…—:()=\-]+$/.test(v))return false
 if(k==='person' && (/^[一-龥]+$/.test(v)&&noNames.test(v)&&!/^于[一-龥]{1,2}$/.test(v)||v.length<2||headerKind(v)))return false
 if(k==='org' && (invalidOrg.test(v)||/^(?:银行|营业部|集团|支行|总行|分公司|有限公司|公司银行|学校|医院|管理局|项目组|法院|人民法院|仲裁机构|仲裁委员会)$/.test(v)))return false
 return true
}
function partyKind(v){return (personRE.test(v)||/^[\u3400-\u9fff]{2,3}$/.test(v)&&!noNames.test(v))?'person':'org'}
function detectChunk(s,hint,model){
 const found=internationalHits(s)
 const put=(k,a,b,via='规则')=>{
   while(a<b&&/\s/.test(s[a]))a++
   while(b>a&&/\s/.test(s[b-1]))b--
   const v=s.slice(a,b)
   if(k==='party'||(k==='org'&&personRE.test(v.replace(/\s/g,''))&&!orgEndRE.test(v)))k=partyKind(v.replace(/\s/g,''))
   if(k==='person'&&orgEndRE.test(v))k='org'
   if(k==='org'&&/^(?:甲方|乙方|丙方|供应商|委托方|受托方)$/.test(v))return
   if(plausible(k,v))found.push({k,a,b,via})
 }
 if(hint && !headerKind(s)&&s.trim()&&s.length<=600)put(hint,0,s.length,'表格字段')
 for(const [k,re,g,check] of rules){
   for(const m of s.matchAll(re)){
     const v=m[g]; if(!v)continue
     let a=m.index+(g?m[0].lastIndexOf(v):0), b=a+v.length
     if(check&&!check(v,a,s))continue
     if(k==='code'&&g) b=a+v.replace(/(?:[一-龥]{2,}(?:[:]|$))$/g,t=>/[号〕】]/.test(t)?t:'').length
     if(k==='person'&&g&&v.startsWith('方')&&/[甲乙丙丁双各对我供需受]/.test(s[a-1]||''))continue
     if(k==='person'&&g&&/^[一-龥]+$/.test(v)&&v.length>4&&!v.includes('·')&& !orgEndRE.test(v))continue
     if(k==='org'&&g&&headerKind(v))continue
     put(k,a,b)
   }
 }
 for(const m of s.matchAll(orgMatcher)){
   let v=m[0].replace(orgPrefix,'')
   v=v.replace(/^(?:致|兹|给|由|请|从|系|至|经|本案|现|关于|对|将|在|与|为|于|本次|以及|交由|提交至|和|及|[(])/,'')
   if(v.length>=3&&!invalidOrg.test(v)&&!orgEndOnly.test(v)&&!/(?:应当|负责|不得|有权|双方|须按|约定|本合同|本协议|承诺|可以|所有|各自)/.test(v))put('org',m.index+m[0].length-v.length,m.index+m[0].length)
 }
 for(const m of s.matchAll(/(?:以下简称|下称|以下称为|又称|简称(?:为)?)\s*[:为]?\s*["“「『《]?([a-z\d\u3400-\u9fff·_-]{2,20})/gi)){
   const a=m.index+m[0].lastIndexOf(m[1]);put('org',a,a+m[1].length,'简称')
 }
 for(const m of s.matchAll(/(?:出席人员|参会人员|参会人|与会人员|参会代表|参加人员|列席|参会者|参与者|与会者|签字人|项目成员|团队成员|参会|抄送|联系人|签署人|项目组成员)\s*[:=]\s*([^。;；|\t]{2,120})/g)){
   const start=m.index+m[0].lastIndexOf(m[1])
   for(const n of m[1].matchAll(new RegExp(knownName,'g')))put('person',start+n.index,start+n.index+n[0].length)
 }
 if(personRE.test(s.trim())&&!headerKind(s))put('person',0,s.length)
 if(/\s/.test(s)){
   const idx=[];let flat=''
   for(let i=0;i<s.length;i++)if(!/\s/.test(s[i])){idx.push(i);flat+=s[i]}
   for(const [k,re,g,check] of rules){
     if(g||!['phone','money','tax','id','secret','email'].includes(k))continue
     for(const m of flat.matchAll(re)){
       let a=idx[m.index],b=idx[m.index+m[0].length-1]+1
       if(check&&!check(m[0],a,s))continue
       if(b-a>m[0].length && !(/[A-Za-z]/.test(m[0])&&k==='email'&&/\s[a-z\d._+-]+@/i.test(s.slice(a,b))))put(k,a,b,'跨空格')
     }
   }
 }
 for(const hit of model){
   const v=s.slice(hit.a,hit.b).trim()
   if(v.length<2||v.length>55||headerKind(v)||/[，,。;；:：|\t]/.test(v)||/^(中国|我国|中华人民共和国|甲方|乙方|中国大陆|银行|有限公司|开户行|企业|金融机构|国家机关|甲乙双方|人民币|双方|用户|服务商|合同法|民法典|人民法院|仲裁委员会|合同|委托人|中方|境内|本合同|甲公司|乙公司|甲方公司|乙方公司|审理法院)$/.test(v))continue
   if(hit.k==='person'&&(v.length>5&&/^[一-龥]+$/.test(v)||noNames.test(v)))continue
   if(hit.k==='address'&&/^(?:人民|国家|国内|当地|当地政府|现场|本市)$/.test(v))continue
   if(hit.multi&&/^(the|i|we|company|name|address|phone|contract|party|date|agreement|total|project|contacts?|email|bank|terms|amount|services|fees|client|payment|company name|api key|invoice)$/iu.test(v))continue
   put(hit.k,hit.a,hit.b,hit.via||(hit.multi?'多语言模型':'本地模型'))
 }
 return found
}
export function detect(text,hint='',model=[]){
 const s=normalize(text)
 if(s.length<=2200)return detectChunk(s,hint,model)
 const out=[]
 for(let i=0;i<s.length;i+=1800){
  const sub=s.slice(i,i+2100)
  const subModel=model.length?model.filter(h=>h.a>=i&&h.b<=i+2100).map(h=>({...h,a:h.a-i,b:h.b-i})):[]
  for(const h of detectChunk(sub,i===0?hint:'',subModel))out.push({...h,a:h.a+i,b:h.b+i})
 }
 return out
}
export function combine(list){
 const out=[]
 for(const h of [...list].sort((x,y)=>x.a-y.a||y.b-x.b)){
   const prev=out.at(-1)
   if(prev && prev.b>h.a){
     if(h.k==='custom'||(h.a<=prev.a&&h.b>=prev.b&&weights[h.k]>weights[prev.k])||((h.b-h.a)>(prev.b-prev.a)&&prev.k!=='custom')||(h.k==='secret'&&prev.k!=='custom')){prev.k=h.k;prev.via=h.via}
     prev.b=Math.max(prev.b,h.b)
   }else out.push({...h})
 }
 return out
}
export function buildMatcher(items,boundary=false){
 const entries=[]
 for(const [word,k] of items){
  if(!word)continue
  entries.push([word,k,k==='custom'?'手动添加':'全文联动',boundary&&k!=='custom'])
 }
 return entries.length?new AhoCorasick(entries):null
}
export function literalHits(s, items, boundary=false){
 if(!items?.length)return []
 if(items.length<=3){
  const found=[]
  for(const [word,k] of items){
   if(!word)continue
   let from=0
   while((from=s.indexOf(word,from))>=0){
    const end=from+word.length
    if(!boundary||k==='custom'||!(/[A-Za-z0-9_]/.test(word[0])&&/[A-Za-z0-9_]/.test(s[from-1]||''))&&!(/[A-Za-z0-9_]/.test(word[word.length-1])&&/[A-Za-z0-9_]/.test(s[end]||''))){
     found.push({a:from,b:end,k,via:k==='custom'?'手动添加':'全文联动'})
    }
    from=end
   }
  }
  return found
 }
 return buildMatcher(items,boundary).search(s)
}
