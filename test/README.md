# Testing Angerona

The fixtures contain fictitious data. Run the tests from the repository root after building the app. The fixture renderer uses the macOS Hiragino Sans GB font. UI and packaged-app tests use isolated profiles. Run these commands sequentially. The format and language tests temporarily add a test entry point to the local app directory.

```sh
source env.sh
python3 -m venv .build/testenv
.build/testenv/bin/python3 -m pip install python-docx python-pptx openpyxl lxml reportlab pillow pymupdf
npm test
node test/fixtures.mjs
node test/variants.mjs
.build/testenv/bin/python3 test/fixtures.py
node test/pipeline.mjs
.build/testenv/bin/python3 test/verify.py
node test/interface.mjs
node test/languages.mjs
AUTO_OCR=1 node test/languages.mjs
```

The independent format checks read the outputs, examine sensitive literals in Office archives, check selected raster pixels and inspect PDF page sizes, attachments, metadata and text layers. The multilingual tests check selected sensitive strings and sample pixels at the four target rows of each generated scan. They do not measure exact OCR transcription or guarantee recall on unrelated documents.

After packaging, check the program directory and run launch tests for the appropriate architecture.

```sh
node scripts/verify-release.mjs
node test/single-instance.mjs arm64
node test/packaged.mjs arm64
node test/save-packaged.mjs arm64
node test/packaged.mjs x64
```

The Mac x64 test requires an Intel Mac or Rosetta on Apple silicon. Verifying the archive for a Windows installer does not exercise Windows installation.
