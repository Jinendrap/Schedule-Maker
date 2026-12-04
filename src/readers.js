// Turns an uploaded file into plain grids of text: [{ name, grid: string[][] }].
// Everything runs in the browser. Heavy libraries are loaded only when needed.
import { itemsToGrid, normDay } from './core.js';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url';

const BASE = import.meta.env.BASE_URL;
const clean = (x) => String(x == null ? '' : x).replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();

export function kindOf(file) {
  const n = file.name.toLowerCase();
  if (/\.(xlsx|xlsm|xls)$/.test(n)) return 'xlsx';
  if (/\.(csv|tsv|txt)$/.test(n)) return 'csv';
  if (/\.pdf$/.test(n) || file.type === 'application/pdf') return 'pdf';
  if (/\.(png|jpe?g|webp)$/.test(n) || /^image\//.test(file.type)) return 'image';
  return null;
}

/* ---------------- Excel / CSV ---------------- */
function sheetToSource(ws, name, XL) {
  if (!ws || !ws['!ref']) return { name, grid: [] };
  const rg = XL.utils.decode_range(ws['!ref']);
  const grid = XL.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '', blankrows: true });
  // spread the value of merged cells over the whole merged area
  (ws['!merges'] || []).forEach((m) => {
    const r0 = m.s.r - rg.s.r, c0 = m.s.c - rg.s.c;
    const v = grid[r0] && grid[r0][c0];
    if (v === '' || v == null) return;
    for (let r = r0; r <= m.e.r - rg.s.r; r++) for (let c = c0; c <= m.e.c - rg.s.c; c++) {
      if (!grid[r]) grid[r] = [];
      if (grid[r][c] === '' || grid[r][c] == null) grid[r][c] = v;
    }
  });
  return { name, grid: grid.map((r) => Array.from(r, clean)) };
}
async function readSheet(data, type) {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(data, { type });
  return wb.SheetNames.map((n) => sheetToSource(wb.Sheets[n], n, XLSX));
}
export async function readPaste(text) {
  if (text.includes('\t')) {
    return [{ name: 'Pasted table', grid: text.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split('\t').map(clean)) }];
  }
  return (await readSheet(text, 'string')).map((s) => ({ ...s, name: 'Pasted table' }));
}

/* ---------------- OCR (PaddleOCR, PP-OCRv4 models through ONNX Runtime, runs on the device) ---------------- */
async function toCanvas(image) {
  if (image instanceof HTMLCanvasElement) return image;
  const bmp = await createImageBitmap(image);
  // enlarge small screenshots, shrink huge photos: text reads best when the long side is 1600-2400px
  const long = Math.max(bmp.width, bmp.height);
  const k = long < 1600 ? 1600 / long : long > 2400 ? 2400 / long : 1;
  const cv = document.createElement('canvas');
  cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
  g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, cv.width, cv.height);
  return cv;
}

// Finds long horizontal and vertical lines (table borders) in a picture.
function imageLines(cv) {
  const w = cv.width, h = cv.height, d = cv.getContext('2d').getImageData(0, 0, w, h).data;
  const dark = (x, y) => { const i = (y * w + x) * 4; return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 < 225; };
  const longest = (len, at, minRun) => {
    let run = 0, gap = 0, best = 0, start = 0, bs = 0;
    for (let k = 0; k < len; k++) {
      if (at(k)) { if (!run) start = k; run += 1 + gap; gap = 0; if (run > best) { best = run; bs = start; } }
      else if (run && ++gap > 2) { run = 0; gap = 0; }
    }
    return best >= minRun ? { a: bs, b: bs + best } : null;
  };
  const H = [], V = [];
  for (let y = 0; y < h; y++) { const l = longest(w, (x) => dark(x, y), w * 0.4); if (l) H.push({ y, ...l }); }
  // inner column borders are interrupted by merged rows (day names, lunch), so add up their pieces
  for (let x = 0; x < w; x++) {
    let run = 0, sum = 0;
    for (let y = 0; y < h; y++) { if (dark(x, y)) run++; else { if (run >= 40) sum += run; run = 0; } }
    if (run >= 40) sum += run;
    if (sum >= h * 0.3) V.push({ x, a: 0, b: sum });
  }
  return { H, V };
}

let ocrReady = null;
function loadPaddle(say) {
  if (!ocrReady) {
    say('Loading the text reader (first time only)…');
    ocrReady = (async () => {
      const ort = await import('onnxruntime-web');
      ort.env.wasm.wasmPaths = { mjs: BASE + 'ocr/ort/ort-wasm-simd-threaded.mjs', wasm: BASE + 'ocr/ort/ort-wasm-simd-threaded.wasm' };
      ort.env.wasm.numThreads = 1; // single thread: works without special server headers
      const { default: Ocr } = await import('@gutenye/ocr-browser');
      return Ocr.create({ models: {
        detectionPath: BASE + 'ocr/paddle/ch_PP-OCRv4_det_infer.onnx',
        recognitionPath: BASE + 'ocr/paddle/ch_PP-OCRv4_rec_infer.onnx',
        dictionaryPath: BASE + 'ocr/paddle/ppocr_keys_v1.txt',
      } });
    })();
    ocrReady.catch(() => { ocrReady = null; });
  }
  return ocrReady;
}

// Picture text often loses spaces ("AnalyticsFoundation", "ProfSeema8:30"). Put them back using only
// the picture's own words, so names are never chopped up.
function fixOcr(grid) {
  const pre = (s) => s
    .replace(/([a-z])([A-Z][a-z])/g, '$1 $2').replace(/([a-z])([A-Z][a-z])/g, '$1 $2')
    .replace(/(-\s?[A-Z])(Dr|Prof|Mr|Mrs|Ms)\b/g, '$1 $2')
    .replace(/([A-Za-z.:+])(\d{1,2}[:.]\d{2})/g, '$1 $2')
    .replace(/(\d)(to|am|pm)\b/gi, '$1 $2').replace(/\bto(\d)/gi, 'to $1')
    .replace(/\s[a-z](?=\d{1,2}[:.]\d{2})/g, '')
    .replace(/(\w)\+(\w)/g, '$1 + $2').replace(/\s+/g, ' ').trim();
  const out = grid.map((row) => row.map(pre));
  const vocab = new Set();
  out.forEach((row) => row.forEach((c) => c.split(/[^A-Za-z]+/).forEach((w) => { if (w.length >= 4) vocab.add(w.toLowerCase()); })));
  const glue = /^([A-Za-z]{4,}?)(and|of|for|the|in)$/i;
  return out.map((row) => row.map((c) => c.replace(/[A-Za-z]{7,}/g, (t) => { const m = t.match(glue); return m && vocab.has(m[1].toLowerCase()) ? m[1] + ' ' + m[2] : t; })));
}

const dk = (d, i) => d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;

// OCR one rectangle of the picture: enlarge it, add a white margin, read it, join the lines in order.
async function readBox(ocr, cv, x0, y0, x1, y1) {
  const w = Math.max(8, Math.round(x1 - x0)), h = Math.max(8, Math.round(y1 - y0)), pad = 12, k = h < 60 ? 3 : 2;
  const c = document.createElement('canvas'); c.width = Math.round(w * k) + pad * 2; c.height = Math.round(h * k) + pad * 2;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high'; g.drawImage(cv, x0, y0, w, h, pad, pad, w * k, h * k);
  const px = g.getImageData(0, 0, c.width, c.height);
  let ink = 0; for (let i = 0; i < px.data.length; i += 4) if (dk(px.data, i) < 170) ink++;
  if (ink / (c.width * c.height) < 0.004) return '';
  const res = await ocr.detect({ data: px.data, width: px.width, height: px.height });
  const sx = c.width / (res.resizedImageWidth || c.width), sy = c.height / (res.resizedImageHeight || c.height);
  return (res.texts || []).filter((l) => l.box && l.text && String(l.text).trim())
    .map((l) => ({ t: String(l.text).trim(), y: (Math.min(...l.box.map((p) => p[1])) + Math.max(...l.box.map((p) => p[1]))) / 2 * sy, x: Math.min(...l.box.map((p) => p[0])) * sx }))
    .sort((a, b) => a.y - b.y || a.x - b.x).map((l) => l.t).join(' ');
}

// A table drawn with borders is read cell by cell, so text can never spill across cells.
async function ocrByCells(cv, ocr, say) {
  const { H, V } = imageLines(cv);
  if (H.length < 3 || V.length < 3) return null;
  const longest = Math.max(...H.map((l) => l.b - l.a));
  const ys = uniqSorted(H.filter((l) => l.b - l.a >= longest * 0.4).map((l) => l.y), 3), xs = uniqSorted(V.map((l) => l.x), 3);
  if (ys.length < 3 || xs.length < 3) return null;
  const W = cv.width, d = cv.getContext('2d').getImageData(0, 0, W, cv.height).data;
  // is the vertical border at xs[c] drawn through this row? (merged cells such as day names have none)
  const border = (r, c) => {
    let hit = 0, tot = 0;
    for (let y = Math.round(ys[r]) + 3; y < ys[r + 1] - 3; y += 2) { tot++; for (let dx = -2; dx <= 2; dx++) { const x = Math.round(xs[c]) + dx; if (dk(d, (y * W + x) * 4) < 225) { hit++; break; } } }
    return tot > 0 && hit / tot > 0.6;
  };
  const nr = ys.length - 1, nc = xs.length - 1, jobs = [];
  for (let r = 0; r < nr; r++) {
    const inner = []; for (let c = 1; c < nc; c++) if (border(r, c)) inner.push(c);
    if (!inner.length) { jobs.push({ r, c: 0, box: [xs[0] + 3, ys[r] + 3, xs[nc] - 3, ys[r + 1] - 3] }); continue; }
    for (let c = 0; c < nc; c++) jobs.push({ r, c, box: [xs[c] + 3, ys[r] + 3, xs[c + 1] - 3, ys[r + 1] - 3] });
  }
  const grid = Array.from({ length: nr }, () => Array(nc).fill(''));
  for (let i = 0; i < jobs.length; i++) {
    say('Reading the table… ' + Math.round((i / jobs.length) * 100) + '%');
    const j = jobs[i];
    grid[j.r][j.c] = await readBox(ocr, cv, ...j.box);
    if (i % 4 === 3) await new Promise((res) => setTimeout(res, 0)); // let the page breathe
  }
  return grid.filter((row) => row.some(Boolean));
}

export async function ocrToGrid(image, say) {
  const cv = await toCanvas(image);
  const ocr = await loadPaddle(say);
  const cells = await ocrByCells(cv, ocr, say);
  if (cells && cells.length >= 3) return fixOcr(cells.map((r) => r.map(clean)));
  say('Reading text from the image…');
  const px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
  const res = await ocr.detect({ data: px.data, width: px.width, height: px.height });
  const sx = cv.width / (res.resizedImageWidth || cv.width), sy = cv.height / (res.resizedImageHeight || cv.height);
  const items = (res.texts || []).filter((l) => l.box && l.text && String(l.text).trim())
    .map((l) => {
      const xs = l.box.map((p) => p[0] * sx), ys = l.box.map((p) => p[1] * sy);
      const y0 = Math.min(...ys), y1 = Math.max(...ys);
      return { t: String(l.text).trim(), x0: Math.min(...xs), x1: Math.max(...xs), y: (y0 + y1) / 2, h: Math.max(1, y1 - y0) };
    });
  if (!items.length) throw new Error('No text could be read from the image.');
  return fixOcr(itemsToGrid(items, 1.2));
}

/* ---------------- PDF ---------------- */
const near = (a, b, t) => Math.abs(a - b) <= t;
function uniqSorted(values, tol) {
  const out = [];
  values.slice().sort((a, b) => a - b).forEach((v) => {
    const last = out[out.length - 1];
    if (last && near(last.sum / last.n, v, tol)) { last.sum += v; last.n++; } else out.push({ sum: v, n: 1 });
  });
  return out.map((o) => o.sum / o.n);
}

// Collects the horizontal and vertical lines the page draws (table borders).
async function pageLines(page, pdfjs, vp) {
  const { OPS, Util } = pdfjs;
  const list = await page.getOperatorList();
  const paint = new Set([OPS.stroke, OPS.closeStroke, OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const H = [], V = [];
  let ctm = [1, 0, 0, 1, 0, 0], stack = [], pending = [];
  const dev = () => Util.transform(vp.transform, ctm);
  const pt = (x, y) => { const m = dev(); return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; };
  const seg = (x0, y0, x1, y1) => {
    const a = pt(x0, y0), b = pt(x1, y1);
    if (near(a[1], b[1], 1) && Math.abs(a[0] - b[0]) > 8) pending.push({ h: true, y: (a[1] + b[1]) / 2, a: Math.min(a[0], b[0]), b: Math.max(a[0], b[0]) });
    else if (near(a[0], b[0], 1) && Math.abs(a[1] - b[1]) > 8) pending.push({ h: false, x: (a[0] + b[0]) / 2, a: Math.min(a[1], b[1]), b: Math.max(a[1], b[1]) });
  };
  list.fnArray.forEach((fn, i) => {
    const args = list.argsArray[i];
    if (fn === OPS.save) stack.push(ctm.slice());
    else if (fn === OPS.restore) ctm = stack.pop() || ctm;
    else if (fn === OPS.transform) ctm = Util.transform(ctm, args);
    else if (fn === OPS.constructPath) {
      const [ops, c] = args; let k = 0, cx = 0, cy = 0, sx = 0, sy = 0;
      ops.forEach((op) => {
        if (op === OPS.moveTo) { cx = sx = c[k++]; cy = sy = c[k++]; }
        else if (op === OPS.lineTo) { const x = c[k++], y = c[k++]; seg(cx, cy, x, y); cx = x; cy = y; }
        else if (op === OPS.curveTo) k += 6;
        else if (op === OPS.curveTo2 || op === OPS.curveTo3) k += 4;
        else if (op === OPS.closePath) { seg(cx, cy, sx, sy); cx = sx; cy = sy; }
        else if (op === OPS.rectangle) {
          const x = c[k++], y = c[k++], w = c[k++], h = c[k++];
          seg(x, y, x + w, y); seg(x, y + h, x + w, y + h); seg(x, y, x, y + h); seg(x + w, y, x + w, y + h);
        }
      });
    } else if (paint.has(fn)) { pending.forEach((s) => (s.h ? H : V).push(s)); pending = []; }
    else if (fn === OPS.endPath) pending = [];
  });
  return { H, V };
}

// Builds the table from the drawn borders: every text piece goes into the cell it sits in.
function gridFromLines(items, H, V) {
  if (H.length < 3 || V.length < 3) return null;
  const longest = Math.max(...H.map((l) => l.b - l.a));
  const ys = uniqSorted(H.filter((l) => l.b - l.a >= longest * 0.4).map((l) => l.y), 3);
  const xs = uniqSorted(V.filter((l) => l.b - l.a >= 12).map((l) => l.x), 3);
  if (ys.length < 3 || xs.length < 3) return null;
  const idx = (arr, v) => { for (let i = 0; i < arr.length - 1; i++) if (v >= arr[i] && v < arr[i + 1]) return i; return -1; };
  const cells = Array.from({ length: ys.length - 1 }, () => Array.from({ length: xs.length - 1 }, () => []));
  let placed = 0;
  items.forEach((it) => {
    const r = idx(ys, it.y - it.h * 0.3), c = idx(xs, (it.x0 + it.x1) / 2);
    if (r >= 0 && c >= 0) { cells[r][c].push(it); placed++; }
  });
  if (placed < items.length * 0.5) return null;
  const grid = cells.map((row) => row.map((list) => {
    if (!list.length) return '';
    const hs = list.map((i) => i.h).sort((a, b) => a - b), tol = hs[Math.floor(hs.length / 2)] * 0.6;
    list.sort((a, b) => a.y - b.y);
    const lines = [];
    list.forEach((it) => { // group words into visual lines first, then read each line left to right
      const L = lines[lines.length - 1];
      if (L && Math.abs(it.y - L.y) <= tol) { L.items.push(it); L.y = L.items.reduce((s, x) => s + x.y, 0) / L.items.length; } else lines.push({ y: it.y, items: [it] });
    });
    return lines.map((L) => L.items.sort((a, b) => a.x0 - b.x0).map((x) => x.t).join(' ')).join(' ');
  }));
  // a merged label row (e.g. "Monday", "Lunch Break") can land in a middle column: move it to column 1
  grid.forEach((row) => {
    const filled = row.map((x, i) => [x, i]).filter(([x]) => x);
    if (filled.length === 1 && filled[0][1] > 0 && (normDay(filled[0][0]) || /lunch|break/i.test(filled[0][0]))) { row[0] = filled[0][0]; row[filled[0][1]] = ''; }
  });
  return grid.filter((row) => row.some(Boolean)).map((r) => r.map(clean));
}

async function readPdf(file, say) {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    say('Reading page ' + p + ' of ' + doc.numPages + '…');
    const page = await doc.getPage(p), vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const items = tc.items.filter((i) => i.str && i.str.trim()).map((i) => {
      const m = pdfjs.Util.transform(vp.transform, i.transform);
      return { t: i.str.trim(), x0: m[4], x1: m[4] + i.width * vp.scale, y: m[5], h: Math.hypot(m[2], m[3]) || 10 };
    });
    let grid;
    if (items.length) {
      const { H, V } = await pageLines(page, pdfjs, vp).catch(() => ({ H: [], V: [] }));
      grid = gridFromLines(items, H, V) || itemsToGrid(items, 0.8);
    } else {
      say('Page ' + p + ' looks scanned. Running OCR…');
      const big = page.getViewport({ scale: 2.5 }), cv = document.createElement('canvas');
      cv.width = big.width; cv.height = big.height;
      await page.render({ canvasContext: cv.getContext('2d'), viewport: big }).promise;
      grid = await ocrToGrid(cv, say);
    }
    pages.push(grid.map((r) => r.map(clean)));
  }
  // one table that continues over several pages becomes one sheet
  const width = (g) => Math.max(0, ...g.map((r) => r.length));
  if (pages.length > 1 && pages.every((g) => width(g) === width(pages[0]))) return [{ name: 'PDF', grid: pages.flat() }];
  return pages.map((grid, i) => ({ name: pages.length > 1 ? 'Page ' + (i + 1) : 'Page 1', grid }));
}

/* ---------------- entry point ---------------- */
export async function readFile(file, say) {
  const kind = kindOf(file);
  if (kind === 'xlsx') return readSheet(await file.arrayBuffer(), 'array');
  if (kind === 'csv') return readSheet(await file.text(), 'string');
  if (kind === 'pdf') return readPdf(file, say);
  if (kind === 'image') return [{ name: 'Image', grid: await ocrToGrid(file, say) }];
  throw new Error('This file type is not supported. Use .xlsx, .csv, .pdf, .png or .jpg.');
}
