from pathlib import Path
import os
from docx import Document
from docx.shared import Inches
from openpyxl import Workbook
from openpyxl.comments import Comment
from pptx import Presentation
from pptx.util import Pt
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from PIL import Image
os.chdir('.build/fixtures')
lines=['信息技术服务合作备忘录','合同编号：HT-2026-381','甲方：上海远杉网络科技有限公司（以下简称“远杉”）','乙方：杭州青鹿信息技术有限公司','法定代表人：王小明','办公地址：浙江省杭州市西湖区文一路15号','电话：13812345678，邮箱：cooperate@example.test','项目名称：山岚二期','服务费为人民币126,800.00元（大写：壹拾贰万陆仟捌佰元整）。','付款条件：签约后15个工作日内支付30%。','服务期限：2026年5月20日至2027年5月19日。','王小明与李四共同负责远杉的项目交接。','双方应遵守保密义务，如有未尽事项，由双方协商解决。','API Key: sk-proj-DEMO000000001234567890','开户行：中国建设银行杭州文一支行','银行账号：6222021100112233445']
Path('memo.txt').write_text('\n'.join(lines))
Path('extra.txt').write_text('姓名：柳青\n甲方：杨清华\n身份证号码：11010119900101321X\nOPENAI_API_KEY="sk-proj-JustForTesting0123456789"\n统一社会信用代码：91310115MA1ABC1234\n---\n-----BEGIN PRIVATE KEY-----\nTestabcBlock\n-----END PRIVATE KEY-----\n')
Path('table.csv').write_text('姓名,单位名称,报价（元）,手机号,说明\n苏晓敏,测试新店,50800,13788881111,保留文字\n')
d=Document()
d.core_properties.author='隐藏敏感作者'
d.sections[0].header.paragraphs[0].text='电话：13922228888'
d.sections[0].footer.paragraphs[0].text='姓名：郭明远'
d.add_heading(lines[0],level=1)
for line in lines[1:]:
 p=d.add_paragraph()
 p.add_run(line[:5]).bold=True
 p.add_run(line[5:9]).italic=True
 p.add_run(line[9:])
d.add_comment(p.runs[0],text='内部评论XYZ',author='陈佳')
t=d.add_table(rows=2,cols=3)
for r,items in enumerate([['姓名','客户名称','报价（元）'],['韩思雨','示例品牌','418000']]):
 for c,text in enumerate(items):t.cell(r,c).text=text
d.add_picture('photo.jpg',width=Inches(5))
d.save('contract.docx')
wb=Workbook()
ws=wb.active
ws.title='含敏感名称'
ws.append(['姓名','公司名称','金额（元）','联系电话','普通说明','计入总额'])
ws.append(['赵小雨','紫色山谷',127500,13988887777,'说明不变','=C2*2'])
ws.append(['隐私客户','不公开',150000,13900001111])
ws.row_dimensions[3].hidden=True
ws['B2'].comment=Comment('注释秘密','隐藏人员')
ws['E2'].hyperlink='https://example.invalid/secretlink'
wb.create_sheet('隐私表')
wb.worksheets[1]['A1']='隐藏单元格'
wb.worksheets[1].sheet_state='hidden'
wb.save('quote.xlsx')
ppt=Presentation()
slide=ppt.slides.add_slide(ppt.slide_layouts[6])
for i,text in enumerate(lines[:9]):
 p=slide.shapes.add_textbox(Pt(30),Pt(20+45*i),Pt(650),Pt(38)).text_frame.paragraphs[0]
 p.add_run().text=text[:7];p.add_run().text=text[7:]
slide.notes_slide.notes_text_frame.text='绝密演讲者备注'
ppt.save('deck.pptx')
pdfmetrics.registerFont(UnicodeCIDFont('STSong-Light'))
pdf=Canvas('mixed.pdf',pagesize=(595,842))
pdf.setAuthor('DEMO-AUTHOR-METADATA')
for j in range(2):
 if j==1:pdf.drawImage('scan.png',12,315,width=570,height=465)
 else:
  pdf.setFont('STSong-Light',14)
  for i,text in enumerate(lines):pdf.drawString(35,798-45*i,text)
 pdf.showPage()
pdf.save()
Image.open('scan.png').save('scan.tif',compression='tiff_lzw')
# Exercise hidden revisions, custom package metadata and a sensitive original media name.
from zipfile import ZipFile, ZIP_DEFLATED
from lxml import etree as ET
with ZipFile('contract.docx') as z: content={n:z.read(n) for n in z.namelist()}
name=next(n for n in content if n.startswith('word/media/'))
new='word/media/private-contact-XZ.jpeg'
content[new]=content.pop(name)
content['word/_rels/document.xml.rels']=content['word/_rels/document.xml.rels'].replace(name[5:].encode(),new[5:].encode())
content['customXml/secret.xml']='<data>身份证原始附件</data>'.encode()
s=content['word/document.xml'].decode()
s=s.replace('</w:p>','<w:del w:author="隐藏敏感作者"><w:r><w:delText>隐藏修订姓名</w:delText></w:r></w:del></w:p>',1)
content['word/document.xml']=s.encode()
with ZipFile('contract.docx','w',ZIP_DEFLATED) as z:
 for name,b in content.items():z.writestr(name,b)
