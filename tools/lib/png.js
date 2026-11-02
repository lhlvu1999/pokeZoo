/* Minimal PNG codec on Node's zlib (no npm dependencies), for tools/prepare_park_art.js and tools/make_park_manifest.js.
 *
 *   decode(buffer)          -> { w, h, data: Uint8ClampedArray (RGBA, 4 bytes per pixel) }
 *   encode({ w, h, data })  -> Buffer. Uses an 8-bit palette (with a tRNS chunk) when the picture has at most 256 colours, which
 *                              is the case of the reduced park art, and plain 8-bit RGBA otherwise. Deterministic: same pixels,
 *                              same bytes.
 *   header(buffer)          -> { w, h, depth, color, interlace } read from the IHDR chunk only (no inflate)
 *
 * Decodes: 8-bit gray, gray + alpha, RGB, RGBA and palette (1, 2, 4 or 8 bits), without interlacing, with tRNS.
 * Anything else (16-bit, Adam7 interlacing, other depths) throws an Error that says what it is: the tools report it and go on.
 */
const zlib = require("zlib");

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }; // PNG colour type -> samples per pixel

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++)
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, body) {
  const out = Buffer.alloc(12 + body.length);
  out.writeUInt32BE(body.length, 0);
  out.write(type, 4, "latin1");
  body.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
  return out;
}

/** The chunks of a PNG file: [{ type, body }] (CRC checked). */
function chunks(buf) {
  if (buf.length < 8 || !buf.subarray(0, 8).equals(SIG))
    throw new Error("not a PNG file");
  const list = [];
  for (let p = 8; p + 12 <= buf.length;) {
    const len = buf.readUInt32BE(p),
      type = buf.toString("latin1", p + 4, p + 8);
    if (p + 12 + len > buf.length)
      throw new Error("truncated PNG (chunk " + type + ")");
    const body = buf.subarray(p + 8, p + 8 + len);
    if (
      crc32(buf.subarray(p + 4, p + 8 + len)) !== buf.readUInt32BE(p + 8 + len)
    )
      throw new Error("bad CRC in chunk " + type);
    list.push({ type, body });
    p += 12 + len;
    if (type === "IEND") break;
  }
  return list;
}

function header(buf) {
  if (
    buf.length < 29 ||
    !buf.subarray(0, 8).equals(SIG) ||
    buf.toString("latin1", 12, 16) !== "IHDR"
  )
    throw new Error("not a PNG file");
  return {
    w: buf.readUInt32BE(16),
    h: buf.readUInt32BE(20),
    depth: buf[24],
    color: buf[25],
    interlace: buf[28],
  };
}

const COLOR_NAME = {
  0: "gray",
  2: "RGB",
  3: "palette",
  4: "gray+alpha",
  6: "RGBA",
};

/** Undoes the PNG scanline filters. `raw` is the inflated stream; returns the unfiltered bytes (h rows of `stride`). */
function unfilter(raw, h, stride, bpp) {
  const out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (stride + 1)],
      src = y * (stride + 1) + 1,
      dst = y * stride,
      up = dst - stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[dst + x - bpp] : 0,
        b = y ? out[up + x] : 0,
        c = x >= bpp && y ? out[up + x - bpp] : 0;
      let v = raw[src + x];
      if (ft === 1) v += a;
      else if (ft === 2) v += b;
      else if (ft === 3) v += (a + b) >> 1;
      else if (ft === 4) {
        const pa = Math.abs(b - c),
          pb = Math.abs(a - c),
          pc = Math.abs(a + b - 2 * c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (ft !== 0) throw new Error("unknown PNG filter type " + ft);
      out[dst + x] = v & 255;
    }
  }
  return out;
}

function decode(buf) {
  const list = chunks(buf),
    ihdr = list.find((c) => c.type === "IHDR");
  if (!ihdr) throw new Error("PNG without IHDR");
  const w = ihdr.body.readUInt32BE(0),
    h = ihdr.body.readUInt32BE(4),
    depth = ihdr.body[8],
    color = ihdr.body[9],
    interlace = ihdr.body[12];
  if (interlace) throw new Error("interlaced (Adam7) PNG is not supported");
  if (!(color in CHANNELS))
    throw new Error("unsupported PNG colour type " + color);
  if (!(depth === 8 || (color === 3 && depth <= 8)))
    throw new Error(
      `unsupported PNG: ${depth}-bit ${COLOR_NAME[color]} (only 8-bit, and palette up to 8 bits)`,
    );
  const ch = CHANNELS[color],
    bpp = Math.max(1, (ch * depth) >> 3),
    stride = (w * ch * depth + 7) >> 3;
  const idat = Buffer.concat(
    list.filter((c) => c.type === "IDAT").map((c) => c.body),
  );
  const raw = zlib.inflateSync(idat);
  if (raw.length !== h * (stride + 1))
    throw new Error("PNG data has the wrong length");
  const px = unfilter(raw, h, stride, bpp);
  const plte = list.find((c) => c.type === "PLTE"),
    trns = list.find((c) => c.type === "tRNS");
  if (color === 3 && !plte) throw new Error("palette PNG without PLTE");
  const data = new Uint8ClampedArray(w * h * 4);
  const key =
    trns && color === 0 && trns.body.length >= 2
      ? trns.body.readUInt16BE(0)
      : -1;
  const keyRGB =
    trns && color === 2 && trns.body.length >= 6
      ? [0, 2, 4].map((o) => trns.body.readUInt16BE(o))
      : null;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4,
        i = y * stride;
      if (color === 6)
        data.set(
          [
            px[i + x * 4],
            px[i + x * 4 + 1],
            px[i + x * 4 + 2],
            px[i + x * 4 + 3],
          ],
          o,
        );
      else if (color === 2) {
        const r = px[i + x * 3],
          g = px[i + x * 3 + 1],
          b = px[i + x * 3 + 2];
        data.set(
          [
            r,
            g,
            b,
            keyRGB && r === keyRGB[0] && g === keyRGB[1] && b === keyRGB[2]
              ? 0
              : 255,
          ],
          o,
        );
      } else if (color === 4)
        data.set(
          [px[i + x * 2], px[i + x * 2], px[i + x * 2], px[i + x * 2 + 1]],
          o,
        );
      else if (color === 0)
        data.set(
          [px[i + x], px[i + x], px[i + x], px[i + x] === key ? 0 : 255],
          o,
        );
      else {
        const bit = x * depth,
          idx =
            depth === 8
              ? px[i + x]
              : (px[i + (bit >> 3)] >> (8 - depth - (bit & 7))) &
                ((1 << depth) - 1);
        if (idx * 3 + 2 >= plte.body.length)
          throw new Error("palette index out of range");
        data.set(
          [
            plte.body[idx * 3],
            plte.body[idx * 3 + 1],
            plte.body[idx * 3 + 2],
            trns && idx < trns.body.length ? trns.body[idx] : 255,
          ],
          o,
        );
      }
    }
  return { w, h, data };
}

/** Filters every scanline with the type that gives the smallest sum of absolute values (the usual heuristic). */
function filterRows(px, w, h, bpp) {
  const stride = w * bpp,
    out = Buffer.alloc(h * (stride + 1)),
    cand = [0, 1, 2, 3, 4].map(() => Buffer.alloc(stride));
  for (let y = 0; y < h; y++) {
    let best = 0,
      bestSum = Infinity;
    for (let ft = 0; ft < 5; ft++) {
      const f = cand[ft];
      let sum = 0;
      for (let x = 0; x < stride; x++) {
        const cur = px[y * stride + x],
          a = x >= bpp ? px[y * stride + x - bpp] : 0,
          b = y ? px[(y - 1) * stride + x] : 0,
          c = x >= bpp && y ? px[(y - 1) * stride + x - bpp] : 0;
        let pred = 0;
        if (ft === 1) pred = a;
        else if (ft === 2) pred = b;
        else if (ft === 3) pred = (a + b) >> 1;
        else if (ft === 4) {
          const pa = Math.abs(b - c),
            pb = Math.abs(a - c),
            pc = Math.abs(a + b - 2 * c);
          pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        }
        const v = (cur - pred) & 255;
        f[x] = v;
        sum += v < 128 ? v : 256 - v;
      }
      if (sum < bestSum) ((bestSum = sum), (best = ft));
    }
    out[y * (stride + 1)] = best;
    cand[best].copy(out, y * (stride + 1) + 1);
  }
  return out;
}

function encode({ w, h, data }) {
  // Colour table: up to 256 distinct RGBA values (fully transparent pixels all count as one colour: their RGB is irrelevant).
  const index = new Map(),
    table = [];
  let palette = true;
  const idx = new Uint8Array(w * h);
  for (let i = 0; i < w * h && palette; i++) {
    const a = data[i * 4 + 3],
      k =
        a === 0
          ? 0
          : ((data[i * 4] << 24) |
              (data[i * 4 + 1] << 16) |
              (data[i * 4 + 2] << 8) |
              a) >>>
              0 || 1;
    let n = index.get(k);
    if (n === undefined) {
      if (table.length === 256) palette = false;
      else
        ((n = table.length),
          index.set(k, n),
          table.push(
            a === 0
              ? [0, 0, 0, 0]
              : [data[i * 4], data[i * 4 + 1], data[i * 4 + 2], a],
          ));
    }
    idx[i] = n;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = palette ? 3 : 6;
  const parts = [SIG, chunk("IHDR", ihdr)];
  let px;
  if (palette) {
    parts.push(
      chunk("PLTE", Buffer.from(table.flatMap((c) => [c[0], c[1], c[2]]))),
    );
    let last = -1; // the tRNS chunk only needs the entries up to the last that is not opaque
    table.forEach((c, i) => c[3] < 255 && (last = i));
    if (last >= 0)
      parts.push(
        chunk("tRNS", Buffer.from(table.slice(0, last + 1).map((c) => c[3]))),
      );
    px = filterRows(idx, w, h, 1);
  } else
    px = filterRows(
      Buffer.from(data.buffer, data.byteOffset, data.length),
      w,
      h,
      4,
    );
  parts.push(
    chunk("IDAT", zlib.deflateSync(px, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  );
  return Buffer.concat(parts);
}

module.exports = { decode, encode, header, crc32 };
