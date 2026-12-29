<p align="center"><img src="build/angerona-ui.png" width="100" alt="Angerona"></p>
<h1 align="center">Angerona</h1>
<p align="center">Offline document redaction for macOS and Windows<br>安格罗娜 · 离线文件脱敏</p>
<p align="center"><a href="https://github.com/AlvinyfZhang/Angerona/releases/latest">Download installers / 下载安装包</a> · <a href="使用说明.txt">User guide / 使用说明</a> · <a href="build/LOGO.md">Icon story / 标志典故</a></p>

Angerona helps you prepare a reviewable copy of a contract, memo or proposal on your own computer. The app bundles its OCR data, entity models and runtime. It does not require an account, external service or separate model download.

## Getting started

1. Download the installer for **one** platform and processor. Check the published SHA-256 digest. Windows packages are unsigned. Mac builds use a local ad hoc signature and have not been notarized by Apple. Managed devices may restrict installation.
2. Start Angerona. Change the top-right menu between **English**, **简体中文** and **繁體中文**. The same installer includes all three. The language preference persists locally.
3. Pick an OCR language if needed, then import files. Start with the built-in sample to learn the review controls. Drop a file, or paste text for a quick check.
4. Review matches before sharing. Deselect false positives, select text to add a custom term, and draw extra masks over signatures, stamps or missed text. Verify the final exported copy.

| System | Installer |
| --- | --- |
| macOS 13+ · Apple silicon | [Apple silicon DMG](https://github.com/AlvinyfZhang/Angerona/releases/download/v1.2.0/Angerona-1.2.0-macOS-AppleSilicon.dmg) |
| macOS 13+ · Intel | [Intel DMG](https://github.com/AlvinyfZhang/Angerona/releases/download/v1.2.0/Angerona-1.2.0-macOS-Intel.dmg) |
| Windows 10/11 · Intel or AMD | [x64 installer](https://github.com/AlvinyfZhang/Angerona/releases/download/v1.2.0/Angerona-1.2.0-Windows-x64-Setup.exe) |
| Windows 11 · ARM | [ARM64 installer](https://github.com/AlvinyfZhang/Angerona/releases/download/v1.2.0/Angerona-1.2.0-Windows-arm64-Setup.exe) |

## What the export retains

| Input | Output |
| --- | --- |
| DOCX, PPTX, XLSX | Editable copy with basic layout. Comments, revisions, external links, hidden sheets, notes and some complex objects are removed. Formulas become cached values or placeholders. |
| PDF, including scanned or mixed pages | Fresh image-only PDF at the same page dimensions. The original text layer, attachments and annotations are omitted. |
| PNG, JPEG, WebP, BMP, AVIF, TIFF | Flattened PNG, or PDF for multipage TIFF. |
| TXT, MD, CSV, TSV, LOG | UTF-8 text. CSV and TSV quoting is normalized. |
| ZIP archives | Unpacks supported documents (including nested ZIPs up to depth 2) safely into the review queue. |

Existing files are never overwritten. Exports are separate files with neutral names. The app offers numbered placeholders, black bars, editable match lists, manual image masks and ZIP export. Digital signatures on the original do not carry over.

## Language and privacy limits

The interface language, estimated text language and image OCR setting are independent. Unicode text is accepted without a language allowlist. OCR includes PP-OCRv5, Tesseract data for 124 language and variant entries, 37 script entries, and orientation detection. These entries overlap and include historical and vertical variants. See the [pinned inventory](models/ocr-manifest.json).

Detection uses pattern matching with mathematical validation (ID, USCC, Luhn, IBAN), multilingual field names, a 12-layer Chinese BERT entity model, a Chinese company/alias NER model, and a multilingual BERT entity model, accelerated via native multi-threaded ONNX Runtime with WebAssembly fallback. Coverage varies. In particular, short text, mixed scripts, handwriting and faint stamps may be misread. Unsupported scripts and unnamed commercial terms may require manual masking. Select an OCR language or writing system and reimport to retry. Automated redaction cannot guarantee anonymity. File limits include 1 GB per file, up to 100 files per batch, 500 pages per PDF and 300 pages per TIFF.

The renderer uses an in-memory session, disallows external navigation and restricts network requests to packaged resources. The application does not save a substitution map. Operating system backups, synced folders and clipboard history are controlled separately.

## 中文说明

安格罗娜在本机处理合同、备忘录、服务方案、表格、演示文稿、扫描件和照片。每种系统与芯片只需要一个安装包。右上角的语言菜单可以随时切换 English、简体中文和繁體中文，切换不会清空当前复核工作。旁边的 OCR 语言选择器用于下一次导入。

导入文字不限制语种。对于图片、扫描件或盖章页，自动识别可能误判文字体系，尤其是混排、短文本和低清照片。可以先指定语言或文字体系，再重新导入原件。自动识别无法保证找出全部敏感信息，请检查每一页和每张内嵌图，必要时补充关键词、手动框选或遮盖整页。原件不会被覆盖。

## Building from source

The development build uses Node.js 24, Python 3, curl and the pinned npm dependencies. The build machine needs internet access the first time it obtains the packages and model weights. The installed application runs offline. Building all four release targets and checking the disk images requires macOS.

```sh
source env.sh
npm ci
node scripts/licenses.mjs
npm run icons
npm run build
npm test
npm start
```

The first build fetches the assets listed in [scripts/get-ocr.py](scripts/get-ocr.py) and checks them against pinned identifiers. The original Chinese model is in the repository. The larger language resources are packaged in distribution artifacts, outside Git history.

To package, run `npm run pack` and then `npm run check:release`. If you provide a custom Electron cache under `.build/cache/electron`, supply the Electron archives for all target architectures. The installer verifier uses 7-Zip from the packaging cache or a local `7zz`.

[Test instructions](test/README.md) · [Third-party notices](THIRD-PARTY.txt)
