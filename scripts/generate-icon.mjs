import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const SIZE = 1024;
const OUT_DIR = path.join(process.cwd(), "src-tauri", "icons");
const OUT_PATH = path.join(OUT_DIR, "source.png");

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, combined, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function roundedRectSdf(px, py, hw, hh, r) {
  const qx = Math.abs(px) - hw + r;
  const qy = Math.abs(py) - hh + r;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
}

const rgba = Buffer.alloc(SIZE * SIZE * 4);
const center = SIZE / 2;

for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const px = x + 0.5 - center;
    const py = y + 0.5 - center;
    const dist = Math.hypot(px, py);

    // Outer rounded square mask
    const cardDist = roundedRectSdf(px, py, 448, 448, 196);
    const alpha = clamp01(0.5 - cardDist);
    if (alpha <= 0) continue;

    // Background dark slate vertical gradient (#0f172a -> #020617) with subtle teal radial glow
    const vGrad = clamp01((y + 0.5) / SIZE);
    let r = mix(15, 2, vGrad);
    let g = mix(23, 6, vGrad);
    let b = mix(42, 23, vGrad);

    const glow = Math.exp(-(dist * dist) / (2 * 240 * 240)) * 0.28;
    r = mix(r, 5, glow);
    g = mix(g, 150, glow);
    b = mix(b, 155, glow);

    // Subtle crisp #05969b border ring inside card edge
    const borderBand = clamp01(1 - Math.abs(cardDist + 20) / 14);
    if (borderBand > 0) {
      r = mix(r, 5, borderBand * 0.85);
      g = mix(g, 150, borderBand * 0.85);
      b = mix(b, 155, borderBand * 0.85);
    }

    // Crosshair outer circle (#22bec4)
    const ringRadius = 215;
    const ringThickness = 22;
    const ringDist = Math.abs(dist - ringRadius) - ringThickness / 2;
    const ringCov = clamp01(0.5 - ringDist);

    // Four cardinal crosshair ticks (#5cd8dd)
    const tickInner = 112;
    const tickOuter = 308;
    const tickHalfW = 20;
    const inH =
      Math.abs(py) <= tickHalfW &&
      Math.abs(px) >= tickInner &&
      Math.abs(px) <= tickOuter;
    const inV =
      Math.abs(px) <= tickHalfW &&
      Math.abs(py) >= tickInner &&
      Math.abs(py) <= tickOuter;

    // Smooth tick SDF
    const hTickDist = Math.max(
      Math.abs(py) - tickHalfW,
      Math.max(tickInner - Math.abs(px), Math.abs(px) - tickOuter)
    );
    const vTickDist = Math.max(
      Math.abs(px) - tickHalfW,
      Math.max(tickInner - Math.abs(py), Math.abs(py) - tickOuter)
    );
    const tickCov = Math.max(
      clamp01(0.5 - hTickDist),
      clamp01(0.5 - vTickDist),
      inH || inV ? 1 : 0
    );

    // Center dot (#5cd8dd)
    const dotCov = clamp01(0.5 - (dist - 30));

    // Composite crosshair
    if (ringCov > 0) {
      r = mix(r, 34, ringCov);
      g = mix(g, 190, ringCov);
      b = mix(b, 196, ringCov);
    }
    if (tickCov > 0) {
      r = mix(r, 92, tickCov);
      g = mix(g, 216, tickCov);
      b = mix(b, 221, tickCov);
    }
    if (dotCov > 0) {
      r = mix(r, 158, dotCov);
      g = mix(g, 232, dotCov);
      b = mix(b, 235, dotCov);
    }

    const idx = (y * SIZE + x) * 4;
    rgba[idx] = Math.round(r);
    rgba[idx + 1] = Math.round(g);
    rgba[idx + 2] = Math.round(b);
    rgba[idx + 3] = Math.round(alpha * 255);
  }
}

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_PATH, encodePng(SIZE, SIZE, rgba));
console.log(`Generated icon source: ${OUT_PATH} (${SIZE}x${SIZE})`);
