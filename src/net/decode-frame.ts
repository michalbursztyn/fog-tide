import { decodeMotion, frameHeader, MAX_DECODED } from './frame-codec';

export type WirePayload = string | ArrayBuffer | Blob;
export interface DecodedFrame { text: string; message?: unknown; decodedBytes: number; textUnits: number; elapsedMs: number }

/** Bounded decompression, shared by the real worker and the compatible fallback. */
export async function decodeFrame(payload: WirePayload, parse = false): Promise<DecodedFrame> {
  const at = performance.now();
  if (typeof payload === 'string') {
    if (payload.length * 2 > MAX_DECODED) throw Error('Zbyt duża aktualizacja');
    return { text: parse ? '' : payload, ...(parse ? { message: JSON.parse(payload) } : {}), decodedBytes: payload.length * 2, textUnits: payload.length, elapsedMs: performance.now() - at };
  }
  const bytes = new Uint8Array(payload instanceof Blob ? await payload.arrayBuffer() : payload);
  const header = frameHeader(bytes), encoded = header?.payload ?? bytes;
  const compressed = !header || header.format === 1 || header.format === 3;
  let decoded = encoded;
  if (compressed) {
    const reader = new Blob([Uint8Array.from(encoded).buffer]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    let count = 0;
    const parts: Uint8Array[] = [];
    try {
      for (;;) {
        const part = await reader.read(); if (part.done) break;
        count += part.value.byteLength;
        if (count > MAX_DECODED) { await reader.cancel(); throw Error('Zbyt duża aktualizacja'); }
        parts.push(part.value);
      }
    } finally { reader.releaseLock(); }
    decoded = new Uint8Array(count);
    let offset = 0; for (const part of parts) { decoded.set(part, offset); offset += part.byteLength; }
  }
  if (decoded.byteLength > MAX_DECODED) throw Error('Zbyt duża aktualizacja');
  if (header && header.format >= 2) return { text: '', message: decodeMotion(decoded), decodedBytes: decoded.byteLength, textUnits: 0, elapsedMs: performance.now() - at };
  const text = new TextDecoder('utf-8', { fatal: true }).decode(decoded);
  return { text: parse ? '' : text, ...(parse ? { message: JSON.parse(text) } : {}), decodedBytes: decoded.byteLength, textUnits: text.length, elapsedMs: performance.now() - at };
}
