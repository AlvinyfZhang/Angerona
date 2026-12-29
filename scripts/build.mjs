import {build} from 'esbuild'
import {cpSync,mkdirSync,existsSync,rmSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {gunzipSync} from 'node:zlib'
const manifest=JSON.parse(readFileSync('models/ocr-manifest.json'))
if(!existsSync('.build/lang/multilingual.onnx')||!existsSync('.build/lang/multilingual.txt')||Object.keys(manifest.files).some(k=>!existsSync('.build/trained/'+k+'.traineddata.gz')))execFileSync('python3',['scripts/get-ocr.py'],{stdio:'inherit'})
for(const [k,entry] of Object.entries(manifest.files)){
 const bytes=gunzipSync(readFileSync('.build/trained/'+k+'.traineddata.gz'))
 if(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!==entry.sha)throw Error('Invalid OCR asset '+k)
}
for(const [name,digest] of Object.entries({'multilingual.onnx':'1213fdd405d295768b0d41d8214062f2f278f0e3acff6af67d8fd47360d2be0f','multilingual.txt':'fe0fda7c425b48c516fc8f160d594c8022a0808447475c1a7c6d6479763f310c'})){
 if(createHash('sha256').update(readFileSync('.build/lang/'+name)).digest('hex')!==digest)throw Error('Invalid '+name)
}

rmSync('app',{recursive:true,force:true})
mkdirSync('app/assets',{recursive:true})
for(const file of ['main.cjs','preload.cjs','index.html','ui.css','messages.json'])cpSync('src/'+file,'app/'+file)
for(const [from,to] of Object.entries({
 '.build/trained':'tessdata',
 '.build/lang/multilingual.onnx':'multilingual.onnx',
 '.build/lang/multilingual.txt':'multilingual.txt',
 'node_modules/tesseract.js/dist/worker.min.js':'tess.worker.js',
 'node_modules/tesseract.js-core/tesseract-core-simd.wasm.js':'tesseract-core-simd.wasm.js',
 'models/ner.onnx':'ner.onnx','models/vocab.txt':'vocab.txt',
 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm':'ort-wasm-simd-threaded.wasm',
 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs':'ort-wasm-simd-threaded.mjs',
 'node_modules/pdfmarkdown-ppocrv5-models/detection/PP-OCRv5_mobile_det_infer.ort':'det.ort',
 'node_modules/pdfmarkdown-ppocrv5-models/recognition/PP-OCRv5_mobile_rec_infer.onnx':'rec.onnx',
 'node_modules/pdfmarkdown-ppocrv5-models/recognition/ppocrv5_dict.txt':'ocr.txt',
 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs':'pdf.worker.mjs',
 ...Object.fromEntries(['cmaps','standard_fonts','iccs','wasm'].map(f=>['node_modules/pdfjs-dist/'+f,f]))
}))cpSync(from,'app/assets/'+to,{recursive:true})
for(const [name,digest] of Object.entries({'ner.onnx':'80db3cf7b9edc7d1ba4cc20561a46efda957b1f07a27ac911d31304be8baf5f3','vocab.txt':'f7863b040bae29ac474065729355252248c92d41141c1e09fbf21dd3e593a238'})){
 if(createHash('sha256').update(readFileSync('models/'+name)).digest('hex')!==digest)throw Error('Invalid '+name)
}
await build({entryPoints:['src/ui.jsx','src/inference.mjs'],outdir:'app',bundle:true,loader:{".png":"dataurl"},minify:true,format:'esm',platform:'browser',target:'chrome136',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},legalComments:'eof'})
if(existsSync('THIRD-PARTY.txt'))cpSync('THIRD-PARTY.txt','app/THIRD-PARTY.txt')
