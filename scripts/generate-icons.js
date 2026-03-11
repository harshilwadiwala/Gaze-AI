/**
 * Gaze AI 2.0 — Icon Generator
 * Creates a sleek, modern AI eye icon at 16, 32, 48, 128 px.
 *
 * Design: Dark rounded-square background with a glowing emerald almond-eye,
 * radial-gradient iris with spoke texture, pupil, specular highlights,
 * a subtle scanner glow, and thin scan-line accents.
 *
 * Rendering: SDF (signed-distance-field) shapes with multi-sample AA.
 */
import { writeFileSync, mkdirSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const iconsDir = resolve(__dirname, "..", "public", "icons");
mkdirSync(iconsDir, { recursive: true });

// ──────────────────── Helpers ────────────────────

function smoothstep(lo, hi, x) {
  const t = Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}
function len(x, y) { return Math.sqrt(x * x + y * y); }
function lerp(a, b, t) { return a + (b - a) * t; }
function lerpC(c1, c2, t) {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}

// ──────────────────── Palette (0-1) ────────────────────

const C = {
  bg1:        [10/255,  15/255,  30/255],    // deep navy center
  bg2:        [15/255,  23/255,  42/255],    // outer navy
  sclera:     [241/255, 245/255, 249/255],
  irisOuter:  [4/255,   120/255, 87/255],    // #047857
  irisMid:    [16/255,  185/255, 129/255],   // #10b981
  irisInner:  [52/255,  211/255, 153/255],   // #34d399
  irisGlow:   [110/255, 231/255, 183/255],   // #6ee7b7
  pupil:      [2/255,   6/255,   23/255],
  glow:       [16/255,  185/255, 129/255],
  scanLine:   [52/255,  211/255, 153/255],
};

// ──────────────────── Pixel sampler ────────────────────

function samplePixel(fx, fy, size) {
  const cx = size / 2, cy = size / 2;
  const nx = (fx - cx) / size;          // normalized –0.5 … 0.5
  const ny = (fy - cy) / size;
  const px = 1 / size;                  // 1-pixel width in norm space

  // ── 1. Rounded-square background with radial gradient ──
  const cR = 0.12, hS = 0.46;
  const bx = Math.max(Math.abs(nx) - hS + cR, 0);
  const by = Math.max(Math.abs(ny) - hS + cR, 0);
  const bgDist = Math.sqrt(bx * bx + by * by) - cR;
  const bgM = 1 - smoothstep(-px, px * 0.5, bgDist);
  if (bgM < 0.001) return [0, 0, 0, 0];

  const gt = Math.min(1, len(nx, ny) * 2.2);
  let bg = lerpC(C.bg1, C.bg2, gt);
  let [r, g, b] = bg;
  let a = bgM;

  // ── 2. Eye shape — lens / vesica piscis ──
  const eyeH = 0.15, eyeW = 0.36;
  const R = (eyeW * eyeW + eyeH * eyeH) / (2 * eyeH);
  const d = R - eyeH;
  const topD = len(nx, ny - d) - R;
  const botD = len(nx, ny + d) - R;
  const eyeD = Math.max(topD, botD);          // <0 inside eye
  const eyeM = 1 - smoothstep(-px, px, eyeD);

  // ── 3. Soft emerald glow around the eye ──
  const glDist = Math.max(0, eyeD);
  const glM = (1 - smoothstep(0, 0.07, glDist)) * 0.3 * bgM;
  r = lerp(r, C.glow[0], glM);
  g = lerp(g, C.glow[1], glM);
  b = lerp(b, C.glow[2], glM);

  // ── 4. Scan line — thin horizontal glow extending beyond eye ──
  const scanW = 0.42;                          // wider than eye
  const scanThick = 0.006;
  const scanFade = 1 - smoothstep(0, scanW, Math.abs(nx));
  const scanM = (1 - smoothstep(scanThick, scanThick + px * 2, Math.abs(ny)))
              * scanFade * 0.45 * bgM;
  r = lerp(r, C.scanLine[0], scanM);
  g = lerp(g, C.scanLine[1], scanM);
  b = lerp(b, C.scanLine[2], scanM);

  if (eyeM > 0.001) {
    // ── 5. Sclera ──
    r = lerp(r, C.sclera[0], eyeM);
    g = lerp(g, C.sclera[1], eyeM);
    b = lerp(b, C.sclera[2], eyeM);

    // ── 6. Iris ──
    const irisR = 0.135;
    const iDist = len(nx, ny);
    const irisM = (1 - smoothstep(irisR - px, irisR + px, iDist)) * eyeM;

    if (irisM > 0.001) {
      const t = Math.min(1, iDist / irisR);   // 0=center 1=edge
      let ic;
      if (t < 0.45) ic = lerpC(C.irisGlow, C.irisInner, t / 0.45);
      else if (t < 0.75) ic = lerpC(C.irisInner, C.irisMid, (t - 0.45) / 0.3);
      else ic = lerpC(C.irisMid, C.irisOuter, (t - 0.75) / 0.25);

      // Radial spoke texture (only at larger sizes)
      if (size >= 32 && iDist > 0.025) {
        const angle = Math.atan2(ny, nx);
        const spokes = size >= 64 ? 24 : 12;
        const spoke = (Math.sin(angle * spokes) * 0.5 + 0.5);
        const si = spoke * 0.18 * (1 - t * 0.3);
        ic = lerpC(ic, C.irisOuter, si);
      }

      // Thin dark ring at iris edge
      const edgeRing = (1 - smoothstep(0, px * 2.5, Math.abs(iDist - irisR))) * 0.5;
      ic = lerpC(ic, C.pupil, edgeRing);

      r = lerp(r, ic[0], irisM);
      g = lerp(g, ic[1], irisM);
      b = lerp(b, ic[2], irisM);

      // ── 7. Pupil ──
      const pupR = 0.045;
      const pupM = (1 - smoothstep(pupR - px, pupR + px, iDist)) * eyeM;
      r = lerp(r, C.pupil[0], pupM);
      g = lerp(g, C.pupil[1], pupM);
      b = lerp(b, C.pupil[2], pupM);
    }

    // ── 8. Primary specular highlight ──
    const h1D = len(nx + 0.04, ny + 0.045);
    const h1R = 0.024;
    const h1M = (1 - smoothstep(h1R - px, h1R + px, h1D)) * eyeM;
    r = lerp(r, 1, h1M);  g = lerp(g, 1, h1M);  b = lerp(b, 1, h1M);

    // ── 9. Secondary smaller highlight ──
    const h2D = len(nx - 0.025, ny + 0.03);
    const h2R = 0.011;
    const h2M = (1 - smoothstep(h2R - px, h2R + px * 0.5, h2D)) * eyeM * 0.55;
    r = lerp(r, 1, h2M);  g = lerp(g, 1, h2M);  b = lerp(b, 1, h2M);
  }

  // ── 10. Eye outline (emerald stroke on boundary) ──
  const olD = Math.abs(eyeD);
  const olM = (1 - smoothstep(0, px * 2.5, olD)) * 0.55 * bgM;
  r = lerp(r, C.glow[0], olM);
  g = lerp(g, C.glow[1], olM);
  b = lerp(b, C.glow[2], olM);

  // ── 11. Corner accent dots (HUD feel) — 128px only ──
  if (size >= 64) {
    const dotR = 0.012;
    const off = 0.37;
    for (const [ox, oy] of [[-off, -off], [off, -off], [-off, off], [off, off]]) {
      const dd = len(nx - ox, ny - oy);
      const dm = (1 - smoothstep(dotR - px, dotR + px, dd)) * bgM * 0.6;
      r = lerp(r, C.glow[0], dm);
      g = lerp(g, C.glow[1], dm);
      b = lerp(b, C.glow[2], dm);
    }
  }

  return [r, g, b, a];
}

// ──────────────────── Render icon ────────────────────

function createPng(size) {
  const pixels = new Uint8Array(size * size * 4);
  const AA = size >= 48 ? 3 : 2;          // supersample grid

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      let tr = 0, tg = 0, tb = 0, ta = 0;

      for (let sy = 0; sy < AA; sy++) {
        for (let sx = 0; sx < AA; sx++) {
          const [sr, sg, sb, sa] = samplePixel(
            x + (sx + 0.5) / AA,
            y + (sy + 0.5) / AA,
            size,
          );
          tr += sr; tg += sg; tb += sb; ta += sa;
        }
      }
      const n = AA * AA;
      pixels[idx]     = Math.round(Math.min(1, tr / n) * 255);
      pixels[idx + 1] = Math.round(Math.min(1, tg / n) * 255);
      pixels[idx + 2] = Math.round(Math.min(1, tb / n) * 255);
      pixels[idx + 3] = Math.round(Math.min(1, ta / n) * 255);
    }
  }
  return encodePng(size, size, pixels);
}

// ──────────────────── Minimal PNG encoder ────────────────────

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8;   // bit depth
  ihdrData[9] = 6;   // RGBA
  ihdrData[10] = 0;  // compression
  ihdrData[11] = 0;  // filter
  ihdrData[12] = 0;  // interlace
  const ihdr = createChunk("IHDR", ihdrData);

  const rawRows = [];
  for (let y = 0; y < height; y++) {
    rawRows.push(Buffer.from([0]));                              // filter: none
    rawRows.push(Buffer.from(rgba.buffer, y * width * 4, width * 4));
  }
  const rawData = Buffer.concat(rawRows);

  const deflated = deflateStored(rawData);
  const adler = adler32(rawData);
  const zlibData = Buffer.alloc(2 + deflated.length + 4);
  zlibData[0] = 0x78; zlibData[1] = 0x01;
  deflated.copy(zlibData, 2);
  zlibData.writeUInt32BE(adler, 2 + deflated.length);

  const idat = createChunk("IDAT", zlibData);
  const iend = createChunk("IEND", Buffer.alloc(0));
  return Buffer.concat([signature, ihdr, idat, iend]);
}

function deflateStored(data) {
  const MAX = 65535, blocks = [];
  let off = 0;
  while (off < data.length) {
    const sz = Math.min(data.length - off, MAX);
    const hdr = Buffer.alloc(5);
    hdr[0] = (off + sz >= data.length) ? 1 : 0;
    hdr.writeUInt16LE(sz, 1);
    hdr.writeUInt16LE(sz ^ 0xFFFF, 3);
    blocks.push(hdr, data.subarray(off, off + sz));
    off += sz;
  }
  return Buffer.concat(blocks);
}

function adler32(data) {
  let a = 1, b = 0;
  for (let i = 0; i < data.length; i++) { a = (a + data[i]) % 65521; b = (b + a) % 65521; }
  return ((b << 16) | a) >>> 0;
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c;
}
function crc32(data) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < data.length; i++) c = crcTable[(c ^ data[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function createChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const tb = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([tb, data])));
  return Buffer.concat([len, tb, data, crc]);
}

// ──────────────────── Generate ────────────────────

for (const size of [16, 32, 48, 128]) {
  const png = createPng(size);
  writeFileSync(resolve(iconsDir, `icon${size}.png`), png);
  console.log(`  ✓ icon${size}.png (${png.length} bytes)`);
}
console.log("Icon generation complete.");
