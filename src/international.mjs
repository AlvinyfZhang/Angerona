import {validIBAN} from './validators.mjs'
// Keep offsets in the source string. Only normalize lookup keys.
const labels={
 person:'full name|name|contact|contact person|signatory|signed by|representative|legal representative|customer name|nom|nom complet|nom et prénom|prénom et nom|signataire|nombre|nombre completo|representante|titular|nome|nome completo|nome e cognome|kontaktnamn|ansprechpartner|vollständiger name|vorname und nachname|naam|volledige naam|nazwa kontaktu|imię i nazwisko|nume|jméno|jméno a příjmení|namn|nimi|navn|ad soyad|ad soyadı|ονοματεπώνυμο|όνομα|имя|фио|ф.и.о.|фамилия имя отчество|контактное лицо|представитель|піб|ім’я|име|име и презиме|аты-жөні|الاسم|الإسم|اسم|الاسم الكامل|اسم العميل|اسم المسؤول|اسم الموظف|الممثل القانوني|نام|نام و نام خانوادگی|پورا نام|שם|שם מלא|איש קשר|नाम|पूरा नाम|संपर्क व्यक्ति|ग्राहक का नाम|নাম|পুরো নাম|பெயர்|పేరు|ಹೆಸರು|പേര്|ਨਾਮ|નામ|නම|ชื่อ|ชื่อ-นามสกุล|ชื่อผู้ติดต่อ|ชื่อเต็ม|họ và tên|họ tên|người liên hệ|tên|nama|nama lengkap|nama penuh|pangalan|pangalan ng kliyente|lebitso|jina|jina kamili|orukọ|氏名|お名前|担当者|担当者名|連絡先担当者|代表取締役|署名者|성명|이름|담당자|대표자|聯絡人|聯繫人|負責人|簽署人|簽約代表|法定代表人姓名',
 org:'employer|organization|organisation|company|company name|corporation|legal entity|client|customer|supplier|vendor|party a|party b|société|entreprise|raison sociale|nom de la société|nom de l’entreprise|compañía|empresa|nombre de la empresa|razón social|nome da empresa|razão social|azienda|società|ragione sociale|unternehmen|firma|firmenname|arbeitgeber|bedrijfsnaam|bedrijf|organisatie|företag|yritys|şirket|şirket adı|εταιρεία|организация|компания|наименование организации|название компании|юридическое лицо|работодатель|компанія|الجهة|الشركة|اسم الشركة|المؤسسة|نام شرکت|نام سازمان|שם החברה|חברה|कंपनी|कंपनी का नाम|संस्था|প্রতিষ্ঠানের নাম|நிறுவனம்|บริษัท|ชื่อบริษัท|công ty|tên công ty|nama perusahaan|perusahaan|syarikat|kampuni|会社名|法人名|企業名|所属|勤務先|契約者|회사명|기관명|법인명|公司名稱|機構名稱|單位名稱|供應商',
 address:'address|billing address|mailing address|registered address|home address|office address|residential address|street address|location|city|postcode|zip code|adresse|adresse postale|siège social|domicile|dirección|domicilio|dirección postal|endereço|morada|indirizzo|sede legale|anschrift|wohnort|sitz|adres|adress|osoite|διεύθυνση|адрес|юридический адрес|адрес проживания|адреса|العنوان|عنوان|عنوان السكن|آدرس|نشانی|כתובת|पता|पूरा पता|ठिकाना|ঠিকানা|முகவரி|చిరునామా|വിലാസം|સરનામું|ที่อยู่|địa chỉ|alamat|anwani|住所|所在地|現住所|주소|地址|住址|聯絡地址|通訊地址',
 money:'amount|contract amount|contract value|total|fee|fees|total amount|price|unit price|budget|salary|payment|montant|prix|montant total|coût|salaire|importe|precio|monto|valor|preço|custo|valor total|importo|prezzo|betrag|preis|gesamtbetrag|kosten|gehalt|bedrag|prijs|cena|kwota|belopp|tutar|ücret|fiyat|ποσό|сумма|стоимость|цена|сумма договора|сума|вартість|المبلغ|القيمة|قيمة العقد|السعر|مبلغ|قیمت|סכום|מחיר|राशि|कुल राशि|अनुबंध राशि|कीमत|টাকার পরিমাণ|தொகை|ยอดเงิน|จำนวนเงิน|ราคา|số tiền|giá|nilai|jumlah|harga|kiasi|契約金額|支払金額|金額|価格|単価|금액|계약금액|가격|金額|報價|單價|總價',
 code:'contract number|contract no.|contract id|agreement id|invoice number|invoice no.|order id|case number|reference|reference number|ref|numéro de contrat|n° de contrat|numéro de dossier|contrat|número de contrato|contrato|número do contrato|contratto|vertragsnummer|aktenzeichen|contractnummer|sözleşme no|номер договора|договор №|номер контракта|رقم العقد|شماره قرارداد|מספר חוזה|अनुबंध संख्या|สัญญาเลขที่|số hợp đồng|nomor kontrak|契約番号|契約書番号|계약번호|合同編號|合約編號',
 id:'passport|passport number|id card|id|national id|identity number|employee id|personal id|social security number|ssn|document number|birth date|date of birth|passeport|numéro de passeport|date de naissance|pasaporte|documento|documento de identidad|dni|cpf|passaporto|reisepass|ausweisnummer|geburtsdatum|паспорт|номер паспорта|инн|رقم الهوية|رقم الجواز|جواز السفر|کد ملی|מספר זהות|पहचान संख्या|आधार संख्या|番号|身分証番号|여권번호|주민등록번호|身分證字號|身份證號',
 tax:'tax id|tax number|vat|vat number|vat id|siret|siren|nif|cnpj|ust-idnr.|steuernummer|partita iva|código fiscal|налоговый номер|الرقم الضريبي|الرقم الضريبي للمنشأة|gstin|法人番号|사업자등록번호|統一編號|稅號',
 bank:'account holder|bank account|account number|account no.|bank name|iban|swift|bic|bank|banque|banco|compte bancaire|cuenta bancaria|número de cuenta|conta bancária|kontonummer|bankverbindung|rekeningnummer|номер счёта|банковский счет|банк|الحساب البنكي|رقم الحساب|البنك|شماره حساب|חשבון בנק|बैंक खाता|खाता संख्या|เลขบัญชี|số tài khoản|rekening|銀行名|口座番号|金融機関|계좌번호|은행|開戶行|銀行帳號',
 phone:'telephone|phone number|phone|mobile|tel|téléphone|tél.|téléphone portable|teléfono|teléfono móvil|telefone|telefono|telefon|telefonnummer|téléphone mobile|celular|téléphone fixe|телефон|номер телефона|мобильный телефон|هاتف|الهاتف|رقم الهاتف|رقم الجوال|تلفن|טלפון|फ़ोन|फोन|मोबाइल|मोबाइल नंबर|ফোন|โทรศัพท์|điện thoại|số điện thoại|telepon|nomor telepon|simu|電話番号|携帯電話|전화번호|휴대폰|聯絡電話|電話',
 email:'mail|email|e-mail|email address|adresse e-mail|courriel|correo|correo electrónico|e-mail-adresse|почта|электронная почта|البريد الإلكتروني|ایمیل|דוא"ל|ईमेल|อีเมล|電子メール|メールアドレス|이메일|電子郵件',
 project:'project|project name|product name|codename|nom du projet|projet|proyecto|nombre del proyecto|projeto|progetto|projekt|projektname|proje|проект|название проекта|اسم المشروع|المشروع|פרויקט|परियोजना|โครงการ|dự án|proyek|プロジェクト名|案件名|件名|프로젝트명|項目名稱|專案名稱',
 business:'payment terms|payment schedule|delivery terms|payment method|scope of services|conditions de paiement|condiciones de pago|condições de pagamento|zahlungsbedingungen|условия оплаты|شروط الدفع|भुगतान की शर्तें|支払条件|지급 조건|付款條件',
 secret:'password|api key|api_key|access token|secret|secret key|token|mot de passe|contraseña|senha|passwort|wachtwoord|şifre|пароль|كلمة المرور|رمز المرور|رمز عبور|סיסמה|पासवर्ड|รหัสผ่าน|mật khẩu|kata sandi|パスワード|비밀번호|密碼|金鑰',
 date:'date|start date|end date|effective date|signed on|fecha|data|datum|дата|التاريخ|تاریخ|תאריך|तिथि|दिनांक|วันที่|ngày|tanggal|日付|契約日|날짜|簽約日期'
}
const fields=new Map()
const key=v=>v.normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim().replace(/\s+/g,' ').toLowerCase()
for(const [k,list] of Object.entries(labels))for(const name of list.split('|'))fields.set(key(name),k)
export function internationalField(raw){return raw.length<=96?fields.get(key(raw).replace(/[:=]$/,'').trim()):undefined}
export function internationalHits(s){
 const out=[]
 function add(k,a,b){
  while(a<b&&/\s/.test(s[a]))a++
  while(b>a&&/\s/.test(s[b-1]))b--
  if(b>a)out.push({k,a,b,via:'多语言规则'})
 }
 // Limit field values to a single line or cell. Never normalize original offsets.
 for(const m of s.matchAll(/(?:^|[\t|;；\n,，]| {2,})([^:：=\n\t;；|,，]{1,50})\s*[:：=]\s*([^|;；\n\t]{1,180}?)(?=[,，]\s*[^,，:：=\n\t]{1,28}[:：=]| {2,}[^ :：]{1,24}[:：=]|$|[\n\t|;；])/gu)){
  const k=internationalField(m[1])
  if(!k||/^[\u3400-\u9fff]+$/.test(m[1])&&!/[銀單約帳額號統項機報聯負簽稱證應徵業資絡貿術戶體郵]/.test(m[1]))continue
  let value=m[2].trimEnd()
  const a=m.index+m[0].lastIndexOf(m[2])
  if(k==='email'){
   const em=value.match(/[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,22}/)
   if(em){add('email',a+em.index,a+em.index+em[0].length);continue}
  }
  add(k,a,a+value.length)
 }
 const matches=(k,re,check)=>{for(const m of s.matchAll(re))if(!check||check(m[0],m.index))add(k,m.index,m.index+m[0].length)}
 matches('email',/(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,22}(?![A-Za-z0-9-])/g)
 matches('phone',/(?<!\p{Nd})\+\p{Nd}{1,3}(?:[\s.()\-‐‑]{0,2}\p{Nd}){6,14}(?!\p{Nd})/gu)
 matches('phone',/(?<!\p{Nd})\p{Nd}{1,3}[ -]\p{Nd}{2,4}[ -]\p{Nd}{3,4}[ -]\p{Nd}{4}(?!\p{Nd})/gu)
 matches('phone',/(?<![\p{L}\p{Nd}])(?:\(\p{Nd}{2,4}\)|\p{Nd}{3})[ .-]?\p{Nd}{3,4}[ .-]\p{Nd}{4}(?!\p{Nd})/gu)
 matches('id',/(?<![\p{L}\p{N}])\p{Nd}{3}-\p{Nd}{2}-\p{Nd}{4}(?!\p{Nd})/gu)
 matches('bank',/\b[A-Z]{2}\d\d(?:[ -]?[\dA-Z]){11,30}\b/g,v=>validIBAN(v))
 matches('money',/(?:\p{Sc}|\b(?:EUR|USD|GBP|CHF|CAD|AUD|INR|CNY|BRL|JPY|KRW|MXN|TRY|RUB|PLN|AED|SAR|HKD|ZAR|EGP|SEK|NOK|DKK|SGD|THB|PHP|IDR|ILS|NGN|VND|PKR|TWD|COP|NZD|MYR|BDT)\b)\s*[+-]?\p{Nd}+(?:[.,'’٬٫\u00a0\u202f ]\p{Nd}+)*(?:\s*[kKmMbB](?![A-Za-z]))?/giu)
 matches('money',/\p{Nd}+(?:[.,'’٬٫\u00a0\u202f ]\p{Nd}+)*\s*(?:\p{Sc}|USD|EUR|JPY|INR|CNY|GBP|AED|BRL|KRW|руб(?:ля|лей)?\.?|грн\.?|دولار|جنيه|ريال|درهم|تومان|रुपये|บาท|đồng|円|원|圓)/giu)
 matches('ratio',/\p{Nd}+(?:[.,٫]\p{Nd}+)?\s*[%‰٪]/gu)
 matches('date',/(?<!\p{Nd})\p{Nd}{1,2}[.\/-]\p{Nd}{1,2}[.\/-]\p{Nd}{4}(?!\p{Nd})/gu)
 matches('network',/(?:https?|ftp):\/\/[^\s<>"'，。；、）)]+/giu)
 matches('code',/(?:№|Nº)\s*[\p{L}\p{N}_/-]{3,45}/gu)
 matches('org',/(?:株式会社|合同会社|有限会社|주식회사)[\p{L}\p{N}・ー＆&]{2,35}/gu)
 matches('org',/\b[A-ZÀ-ÖØ-Þ][\p{L}\p{M}0-9&'.-]{0,30}(?:\s+[\p{Lu}][\p{L}\p{M}0-9&'.-]{0,30}){0,5}\s+(?:GmbH|AG|SAS|SARL|S\.A\.|S\.L\.|S\.p\.A\.|B\.V\.|Ltd\.?|Limited|LLC|Inc\.?|S\.r\.l\.|Pty Ltd|Ltda\.?)(?!\p{L})/gu)
 return out
}
export const englishTags={person:'Name',org:'Company',address:'Address',phone:'Phone',email:'Email',id:'ID',tax:'Tax ID',bank:'Account',money:'Amount',ratio:'Rate',code:'Reference',project:'Project',date:'Date',business:'Terms',secret:'Secret',network:'URL',custom:'Redacted'}
