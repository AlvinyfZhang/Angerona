import pathlib,zipfile,io
from lxml import etree as ET
from docx import Document
from pptx import Presentation
from openpyxl import load_workbook
from PIL import Image,ImageStat
import pymupdf
out=pathlib.Path('.build/output')
tokens=['上海远杉','远杉','青鹿','示例品牌','山岚二期','HT-2026-381','王小明','李四','文一路15号','13812345678','cooperate@example.test','126,800','壹拾贰万','6222021100112233445','sk-proj','韩思雨','13922228888','郭明远','418000','隐藏敏感作者','内部评论XYZ','绝密演讲者备注','隐私客户','含敏感名称','隐藏单元格','隐藏人员','注释秘密','secretlink','赵小雨','紫色山谷','127500','13988887777','苏晓敏','测试新店','50800','13788881111','柳青','杨清华','11010119900101321X','91310115MA1ABC1234','TestabcBlock','DEMO-AUTHOR-METADATA','身份证原始附件','隐藏修订姓名','private-contact-XZ']
def no_leak(s,where):
 for t in tokens: assert t not in s,(t,where)
def dark(image,x,y):
 r,g,b=image.convert('RGB').getpixel((int(x),int(y)))
 assert max(r,g,b)<55,(r,g,b,x,y)
for f in ['contract.docx.docx','quote.xlsx.xlsx','deck.pptx.pptx']:
 with zipfile.ZipFile(out/f) as z:
  assert z.testzip() is None
  no_leak('\n'.join(z.namelist()),f)
  for name in z.namelist():
   assert not any(i in name for i in ('docProps','notesSlides','comments','sharedStrings','externalLinks','embeddings'))
   if name.endswith(('.xml','.rels')):
    raw=z.read(name)
    no_leak(raw.decode('utf-8'),name)
    tree=ET.fromstring(raw)
    no_leak(''.join(tree.itertext()),name)
    assert b'TargetMode="External"' not in raw
   elif 'media/' in name:
    im=Image.open(io.BytesIO(z.read(name)))
    dark(im,1010,835);dark(im,350,200)
doc=Document(out/'contract.docx.docx')
assert doc.tables[0].cell(1,0).text.startswith('〔姓名')
assert doc.paragraphs[1].runs[0].bold and len(doc.inline_shapes)==1
assert '双方应遵守保密义务' in ''.join(p.text for p in doc.paragraphs)
wb=load_workbook(out/'quote.xlsx.xlsx')
assert wb.sheetnames==['Sheet1'] and wb.active['C2'].value=='〔金额1〕'
assert wb.active['E2'].value=='说明不变' and wb.active['F2'].value=='〔公式已移除〕'
assert len(Presentation(out/'deck.pptx.pptx').slides)==1
for f in ['memo.txt.txt','extra.txt.txt','table.csv.csv']:
 no_leak((out/f).read_text(),f)
for f in ['scan.png.png','photo.jpg.png','scan.tif.png']:
 im=Image.open(out/f)
 for x,y in [(340,203),(448,300),(358,393),(328,485),(386,581),(516,676),(1010,835)]:dark(im,x,y)
 assert not im.getexif()
for f in ['tilt6.jpg.png','tilt-90.jpg.png','tilt180.jpg.png','tilt90.jpg.png']:
 import math
 angle=math.radians(int(f[4:].split('.')[0]))
 im=Image.open(out/f);c=im.width/2
 for x,y in [(340,203),(448,300),(358,393),(328,485),(386,581),(516,676),(1010,835)]:
  a=x-650;b=y-530
  dark(im,c+a*math.cos(angle)-b*math.sin(angle),c+a*math.sin(angle)+b*math.cos(angle))
seals=Image.open(out/'seals.png.png')
for x in [192,545,898]:
 for d in [-135,0,135]:dark(seals,x+d,275)
pdf=pymupdf.open(out/'mixed.pdf.pdf')
assert len(pdf)==2 and not pdf.metadata['author'] and not pdf.embfile_count()
for i,page in enumerate(pdf):
 assert not page.get_text() and not page.get_links() and not list(page.annots())
 assert abs(page.rect.width-595)<.1 and abs(page.rect.height-842)<.1
 pix=page.get_pixmap(matrix=pymupdf.Matrix(1.3,1.3))
 pix.save(str(out/('check'+str(i)+'.png')))
 im=Image.open(out/('check'+str(i)+'.png'))
 if i==0:
  for j in [1,2,3,4,5,7,9,14,15]:dark(im,185,(44+45*j-5)*1.3)
 else:dark(im,(12+1010*570/1300)*1.3,(62+835*465/1060)*1.3)
print('OK independent readback, sensitive literals, hidden entries, page sizes, text layers, pixel checks, editable Office documents')
