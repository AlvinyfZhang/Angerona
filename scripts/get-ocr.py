"""Build-only fetch. Every byte of OCR data is checked before packaging."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib, json, subprocess
root=Path(__file__).resolve().parents[1]
manifest=json.loads((root/'models/ocr-manifest.json').read_text())
target=root/'.build'/'tessdata'
target.mkdir(parents=True,exist_ok=True)
def download(item):
    name,source=item
    dest=target/(name+'.traineddata')
    def valid(p):
        if not p.exists() or p.stat().st_size!=source['size']: return False
        return hashlib.sha1(f"blob {source['size']}\0".encode()+p.read_bytes()).hexdigest()==source['sha']
    if valid(dest):return
    url=f"https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/{manifest['revision']}/{source['path']}"
    temp=dest.with_suffix('.tmp')
    subprocess.run(['curl','--fail','--location','--silent','--show-error','--retry','3','--max-time','180',url,'-o',str(temp)],check=True)
    if not valid(temp): raise RuntimeError('Invalid OCR file '+name)
    temp.replace(dest)
if __name__=='__main__':
    with ThreadPoolExecutor(max_workers=6) as pool:
        jobs=[pool.submit(download,it) for it in manifest['files'].items()]
        problems=[]
        for i,job in enumerate(as_completed(jobs),1):
            try:job.result()
            except Exception as ex:problems.append(str(ex))
            if i%20==0:print(i,'/',len(jobs),'checked',flush=True)
        if problems:raise SystemExit('\n'.join(problems))
        print('All',len(jobs),'OCR resources verified')
    import gzip, os
    compressed=root/'.build'/'trained'
    compressed.mkdir(exist_ok=True)
    def pack(name):
        dest=compressed/(name+'.traineddata.gz')
        source=target/(name+'.traineddata')
        if dest.exists() and dest.stat().st_mtime_ns>source.stat().st_mtime_ns and gzip.decompress(dest.read_bytes())==source.read_bytes(): return
        stage=dest.with_suffix('.gz.tmp')
        stage.write_bytes(gzip.compress(source.read_bytes(),compresslevel=6,mtime=0))
        stage.replace(dest)
    with ThreadPoolExecutor(max_workers=5) as pool:
        list(pool.map(pack,manifest['files']))
    base='https://huggingface.co/onnx-community/bert-base-multilingual-cased-ner-hrl-ONNX/resolve/cfe67b1c1c4c91c1b26ac192955fc0971e62d8c8/'
    lang=root/'.build'/'lang'
    lang.mkdir(exist_ok=True)
    for name,url,sha in [
        ('multilingual.onnx',base+'onnx/model_quantized.onnx','1213fdd405d295768b0d41d8214062f2f278f0e3acff6af67d8fd47360d2be0f'),
        ('multilingual.txt',base+'vocab.txt','fe0fda7c425b48c516fc8f160d594c8022a0808447475c1a7c6d6479763f310c'),
        ('company.onnx','https://huggingface.co/AxcLogo/chinese-company-name-ner/resolve/4ebc7e4ee2f6203833066f13bc94e96edd40a363/model.onnx','54c706926aff9bad8b9196447d5147e0f859e8d47cdc833363ddea89d19e4129'),
        ('company-tokenizer.json','https://huggingface.co/AxcLogo/chinese-company-name-ner/resolve/4ebc7e4ee2f6203833066f13bc94e96edd40a363/tokenizer.json','724c7d5de601621d623bcda7e986e09ff4c89d6bafaa5da1cdc88614cac0f2ac'),
        ('bert4ner-fp32.onnx','https://huggingface.co/valiant9000/bert4ner-base-chinese-onnx/resolve/9a80e24ff86ef564fc1c8b63c5ac4e1d82cc9420/onnx/model.onnx','e5ebf99c76090f51cee5309f1a2e926659b7c106d317097e1f13741304cb0e7e')]:
        dest=lang/name
        if not dest.exists():subprocess.run(['curl','-fLsS','--retry','3',url,'-o',str(dest)],check=True)
        if hashlib.sha256(dest.read_bytes()).hexdigest()!=sha:raise RuntimeError('Invalid model asset: '+name)
    int8=lang/'bert4ner-int8.onnx'
    if not int8.exists():
        from onnxruntime.quantization import quantize_dynamic, QuantType
        quantize_dynamic(str(lang/'bert4ner-fp32.onnx'),str(int8),weight_type=QuantType.QUInt8)
    print('Entity weights and tokenizers verified')
