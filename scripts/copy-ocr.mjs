// Copies the OCR engine (PaddleOCR models + ONNX Runtime) out of node_modules into public/ocr
// so the site serves them itself (no outside CDN needed). Runs automatically before dev/build.
import { cpSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const nm = 'node_modules';
const out = 'public/ocr';
mkdirSync(join(out, 'paddle'), { recursive: true });
mkdirSync(join(out, 'ort'), { recursive: true });

const models = join(nm, '@gutenye/ocr-models/assets');
for (const f of ['ch_PP-OCRv4_det_infer.onnx', 'ch_PP-OCRv4_rec_infer.onnx', 'ppocr_keys_v1.txt']) {
  if (!existsSync(join(models, f))) throw new Error('OCR model not found: ' + f);
  cpSync(join(models, f), join(out, 'paddle', f));
}
for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  cpSync(join(nm, 'onnxruntime-web/dist', f), join(out, 'ort', f));
}
console.log('OCR files copied to public/ocr');
