import { inflateSync } from 'node:zlib';

const PNG_HEADER = '89504e470d0a1a0a0000000d49484452';
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const MAX_SIDE = 400;

// Reads the small 8-bit PNG covers served by IGDB. Returns null for anything else.
export function decodePng(png) {
  if (png.length < 57 || png.subarray(0, 16).toString('hex') !== PNG_HEADER) return null;
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20), type = png[25], channels = CHANNELS[type];
  if (!width || !height || width > MAX_SIDE || height > MAX_SIDE || png[24] !== 8 || !channels || png[28]) return null;
  const data = [];
  let palette = null;
  for (let offset = 8; offset + 12 <= png.length;) {
    const end = offset + 12 + png.readUInt32BE(offset);
    if (end > png.length) return null;
    const chunk = png.toString('latin1', offset + 4, offset + 8);
    if (chunk === 'PLTE') palette = png.subarray(offset + 8, end - 4);
    else if (chunk === 'IDAT') data.push(png.subarray(offset + 8, end - 4));
    offset = end;
  }
  if (type === 3 && !palette) return null;
  const stride = width * channels;
  let raw;
  try { raw = inflateSync(Buffer.concat(data), { maxOutputLength: (stride + 1) * height }); } catch { return null; }
  if (raw.length !== (stride + 1) * height) return null;

  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    if (filter > 4) return null;
    for (let x = 0; x < stride; x++) {
      const at = y * stride + x;
      const left = x >= channels ? pixels[at - channels] : 0;
      const up = y ? pixels[at - stride] : 0;
      const corner = y && x >= channels ? pixels[at - stride - channels] : 0;
      let predicted = 0;
      if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) {
        const a = Math.abs(up - corner), b = Math.abs(left - corner), c = Math.abs(left + up - 2 * corner);
        predicted = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      pixels[at] = raw[y * (stride + 1) + 1 + x] + predicted;
    }
  }

  const rgb = Buffer.alloc(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    const at = i * channels;
    for (let c = 0; c < 3; c++) {
      rgb[i * 3 + c] = type === 3 ? palette[pixels[at] * 3 + c] ?? 0 : pixels[at + (channels >= 3 ? c : 0)];
    }
  }
  return { width, height, rgb };
}

// Averages the cover into `columns` blocks. Only this reduced bitmap leaves the server.
export function mosaic({ width, height, rgb }, columns) {
  const rows = Math.max(1, Math.round(columns * height / width));
  const stride = Math.ceil(columns * 3 / 4) * 4;
  const bmp = Buffer.alloc(54 + stride * rows);
  bmp.write('BM');
  bmp.writeUInt32LE(bmp.length, 2);
  bmp.writeUInt32LE(54, 10);
  bmp.writeUInt32LE(40, 14);
  bmp.writeInt32LE(columns, 18);
  bmp.writeInt32LE(-rows, 22); // Negative height stores rows from top to bottom.
  bmp.writeUInt16LE(1, 26);
  bmp.writeUInt16LE(24, 28);
  for (let row = 0; row < rows; row++) {
    const top = Math.floor(row * height / rows), bottom = Math.max(top + 1, Math.floor((row + 1) * height / rows));
    for (let column = 0; column < columns; column++) {
      const start = Math.floor(column * width / columns), end = Math.max(start + 1, Math.floor((column + 1) * width / columns));
      const sum = [0, 0, 0];
      for (let y = top; y < bottom; y++) for (let x = start; x < end; x++) {
        for (let c = 0; c < 3; c++) sum[c] += rgb[(y * width + x) * 3 + c];
      }
      const count = (bottom - top) * (end - start);
      for (let c = 0; c < 3; c++) bmp[54 + row * stride + column * 3 + c] = Math.round(sum[2 - c] / count);
    }
  }
  return `data:image/bmp;base64,${bmp.toString('base64')}`;
}
