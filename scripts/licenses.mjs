import fs from 'node:fs'
const read=f=>fs.readFileSync(f,'utf8')
const packages=['electron','react','react-dom','scheduler','lucide-react','fflate','pdfjs-dist','pdf-lib','@pdf-lib/standard-fonts','@pdf-lib/upng','pdf-lib/node_modules/tslib','pako','jsqr','utif','chardet','trigram-utils','collapse-white-space','n-gram','tesseract.js','tesseract.js-core','wasm-feature-detect','zlibjs','bmp-js','idb-keyval','is-url','regenerator-runtime','pdfmarkdown-ppocrv5-models']
let notes=`Angerona · 第三方组件及许可 / Third-party notices

本软件不包含在线服务。以下地址只标明依赖和权重的来源，运行时不会访问。
BERT Base Chinese NER (INT8 quantized), valiant9000/bert4ner-base-chinese-onnx (from shibing624/bert4ner-base-chinese)
https://huggingface.co/valiant9000/bert4ner-base-chinese-onnx/tree/9a80e24ff86ef564fc1c8b63c5ac4e1d82cc9420
https://huggingface.co/shibing624/bert4ner-base-chinese
Apache License 2.0.
Chinese Company Name NER (INT8), AxcLogo/chinese-company-name-ner
https://huggingface.co/AxcLogo/chinese-company-name-ner/tree/4ebc7e4ee2f6203833066f13bc94e96edd40a363
Unmodified model.onnx and tokenizer.json, Apache License 2.0.
Multilingual entity recognizer, Davlan/bert-base-multilingual-cased-ner-hrl.
Original model by David Ifeoluwa Adelani et al., distributed under the Academic Free License 3.0.
Unmodified ONNX Community quantized model and vocabulary, renamed for packaging.
https://huggingface.co/onnx-community/bert-base-multilingual-cased-ner-hrl-ONNX/tree/cfe67b1c1c4c91c1b26ac192955fc0971e62d8c8
https://huggingface.co/Davlan/bert-base-multilingual-cased-ner-hrl
Original model weights, configuration and upstream documentation are available at these addresses.
Tesseract tessdata_fast and script data, Tesseract OCR contributors. Apache License 2.0.
Data files redistributed without modification in gzip archives. Script names are prefixed with script_.
https://github.com/tesseract-ocr/tessdata_fast/tree/87416418657359cb625c412a48b6e1d6d41c29bd
PP-OCRv5 Mobile detection and recognition, PaddleOCR, Apache License 2.0.
https://github.com/PaddlePaddle/PaddleOCR
Unmodified conversions via https://github.com/PT-Perkasa-Pilar-Utama/ppu-paddle-ocr-models
and pdfmarkdown-ppocrv5-models 1.0.0. See Apache License below.
PDF.js resource license files accompany the font files, CMaps, ICC profiles and WASM binaries.
Electron Chromium notices are also included in the application bundle.
`
for(const p of packages){
 const dir='node_modules/'+p+'/'
 const license=fs.readdirSync(dir).find(f=>/^licen[cs]e(\.md|\.txt|-MIT)?$/i.test(f))
 if(!license)throw Error('No license for '+p)
 const pkg=JSON.parse(read(dir+'package.json'))
 notes+='\n\n===== '+pkg.name+' '+pkg.version+' · '+pkg.license+' =====\n\n'+read(dir+license)
}
notes+='\n\n===== ONNX Runtime Node 1.23.2 / Web & Common 1.24.3 =====\n'+read('models/ORT-LICENSE.txt')+'\n'+read('models/ORT-THIRD-PARTY.txt')
notes+='\n===== franc 6.2.0 =====\n'+read('models/FRANC-LICENSE.txt')
notes+='\n===== Academic Free License 3.0 =====\n'+read('models/AFL-3.0.txt')
notes+='\n===== Tesseract OCR language data =====\n'+read('models/TESSDATA-LICENSE.txt')
fs.writeFileSync('THIRD-PARTY.txt',notes)
