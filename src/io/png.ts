export const PNG_KEYWORD = 'silsilah';

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

let crcTable: Uint32Array | undefined;

export function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export function isPng(data: Uint8Array): boolean {
  return SIGNATURE.every((b, i) => data[i] === b);
}

interface Chunk {
  type: string;
  start: number;
  end: number;
  data: Uint8Array;
}

function* chunks(png: Uint8Array): Generator<Chunk> {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let offset = SIGNATURE.length;
  while (offset + 12 <= png.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...png.subarray(offset + 4, offset + 8));
    const dataStart = offset + 8;
    const end = dataStart + length + 4;
    if (end > png.length) return;
    yield { type, start: offset, end, data: png.subarray(dataStart, dataStart + length) };
    if (type === 'IEND') return;
    offset = end;
  }
}

const latin1 = (text: string) => Uint8Array.from(text, (ch) => ch.charCodeAt(0) & 0xff);

function makeChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(latin1(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function isOurText(chunk: Chunk, keyword: string): boolean {
  if (chunk.type !== 'iTXt') return false;
  const kw = latin1(keyword);
  return chunk.data.length > kw.length && kw.every((b, i) => chunk.data[i] === b) && chunk.data[kw.length] === 0;
}

// iTXt: keyword \0 flag(0) method(0) lang \0 translated \0 UTF-8 text; inserted before IEND.
export function embedText(png: Uint8Array, text: string, keyword = PNG_KEYWORD): Uint8Array {
  if (!isPng(png)) throw new Error('Not a PNG file');
  const body = new TextEncoder().encode(text);
  const header = latin1(keyword);
  const data = new Uint8Array(header.length + 5 + body.length);
  data.set(header, 0);
  data.set([0, 0, 0, 0, 0], header.length);
  data.set(body, header.length + 5);
  const textChunk = makeChunk('iTXt', data);

  const parts: Uint8Array[] = [png.subarray(0, SIGNATURE.length)];
  let inserted = false;
  for (const chunk of chunks(png)) {
    if (isOurText(chunk, keyword)) continue;
    if (chunk.type === 'IEND') {
      parts.push(textChunk);
      inserted = true;
    }
    parts.push(png.subarray(chunk.start, chunk.end));
  }
  if (!inserted) throw new Error('PNG has no IEND chunk');
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export function extractText(png: Uint8Array, keyword = PNG_KEYWORD): string | null {
  if (!isPng(png)) return null;
  for (const chunk of chunks(png)) {
    if (!isOurText(chunk, keyword)) continue;
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    const stored = view.getUint32(chunk.end - 4);
    if (crc32(png.subarray(chunk.start + 4, chunk.end - 4)) !== stored) return null;
    const d = chunk.data;
    let i = keyword.length + 1;
    const compressed = d[i] === 1;
    if (compressed) return null;
    i += 2;
    while (i < d.length && d[i] !== 0) i++;
    i++;
    while (i < d.length && d[i] !== 0) i++;
    i++;
    return new TextDecoder('utf-8').decode(d.subarray(i));
  }
  return null;
}
