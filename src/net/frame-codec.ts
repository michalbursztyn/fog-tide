// Optional streams-v2 envelope. Legacy gzip/JSON remains readable without negotiation.
export type FrameLane = 'state' | 'motion';
export const FRAME_HEADER = 6;
export const MAX_DECODED = 32 * 1024 * 1024;
const MAGIC = [80, 77, 70, 50]; // PMF2
export interface FrameHeader { lane: FrameLane; format: 0 | 1 | 2 | 3; payload: Uint8Array }
export function frameHeader(bytes: Uint8Array): FrameHeader | null {
  if (!MAGIC.every((value, i) => bytes[i] === value)) return null;
  if (bytes.length < FRAME_HEADER || bytes[4] > 1 || bytes[5] > 3 || (bytes[5] >= 2 && bytes[4] !== 1)) throw Error('Nieprawidłowa ramka sieciowa');
  return { lane: bytes[4] ? 'motion' : 'state', format: bytes[5] as FrameHeader['format'], payload: bytes.subarray(FRAME_HEADER) };
}
export function envelope(payload: Uint8Array, lane: FrameLane, format: FrameHeader['format']): Uint8Array {
  const bytes = new Uint8Array(payload.byteLength + FRAME_HEADER);
  bytes.set(MAGIC); bytes[4] = lane === 'motion' ? 1 : 0; bytes[5] = format; bytes.set(payload, FRAME_HEADER);
  return bytes;
}
export const independentControl = (text: string): boolean => /^\s*\{\s*"type"\s*:\s*"(?:pong|result|error)"\s*[,}]/.test(text);

export interface MotionFrame {
  type: 'motion'; serial: number; tick: number; time: number; speed: number; base: number;
  units: number[][]; owned: number[][]; gone: number[];
}
const uint = (n: number, max = 0xffffffff) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const scaled = (n: number, scale: number, min: number, max: number): number | null => {
  const value = Math.round(n * scale);
  return Number.isFinite(n) && value >= min && value <= max && value / scale === n ? value : null;
};
const xy = (n: number, scale: number) => scaled(n, scale, -0x80000000, 0x7fffffff);

/** Lossless for the already rounded public wire samples. Unrepresentable data uses JSON instead. */
export function encodeMotion(frame: MotionFrame): Uint8Array | null {
  if (![frame.serial, frame.tick, frame.base].every(n => uint(n)) || !Number.isFinite(frame.time) || ![0, 1, 2, 4].includes(frame.speed)
    || ![frame.units.length, frame.owned.length, frame.gone.length].every(n => uint(n, 65535))) return null;
  let size = 64 + frame.units.length * 15 + frame.gone.length * 5;
  for (const row of frame.units) if (row.length !== 3 || !uint(row[0]) || xy(row[1], 100) === null || xy(row[2], 100) === null) return null;
  for (const row of frame.owned) {
    const knots = (row.length - 5) / 3 + 1;
    if (!Number.isInteger(knots) || knots < 1 || knots > 25 || !uint(row[0]) || !uint(row[1]) || !Number.isFinite(row[2]) || row[2] <= 0
      || xy(row[3], 1e5) === null || xy(row[4], 1e5) === null) return null;
    let previous = 0;
    for (let i = 5; i < row.length; i += 3) {
      const t = scaled(row[i], 1e4, 1, 65535);
      if (t === null || t <= previous || xy(row[i + 1], 1e5) === null || xy(row[i + 2], 1e5) === null) return null;
      previous = t;
    }
    size += 37 + (knots - 1) * 13;
  }
  if (!frame.gone.every(id => uint(id)) || size > MAX_DECODED) return null;
  const bytes = new Uint8Array(size), data = new DataView(bytes.buffer);
  let at = 0;
  const integer = (value: number) => { while (value >= 128) { bytes[at++] = value % 128 | 128; value = Math.floor(value / 128); } bytes[at++] = value; };
  const signed = (value: number) => integer(value >= 0 ? value * 2 : -value * 2 - 1);
  const f64 = (value: number) => { data.setFloat64(at, value, true); at += 8; };
  const rates = [...new Set(frame.owned.map(row => row[2]))], rateIndex = new Map(rates.map((rate, index) => [rate, index]));
  f64(frame.time); bytes[at++] = frame.speed; integer(frame.serial); integer(frame.tick); integer(frame.base);
  integer(frame.units.length); integer(frame.owned.length); integer(frame.gone.length); integer(rates.length);
  for (const rate of rates) f64(rate);
  let id = 0, px = 0, py = 0;
  for (const row of frame.units) {
    const x = xy(row[1], 100)!, y = xy(row[2], 100)!;
    signed(row[0] - id); signed(x - px); signed(y - py); id = row[0]; px = x; py = y;
  }
  id = 0; let seq = 0;
  for (const row of frame.owned) {
    signed(row[0] - id); signed(row[1] - seq); integer(rateIndex.get(row[2])!); bytes[at++] = (row.length - 5) / 3 + 1;
    id = row[0]; seq = row[1]; px = xy(row[3], 1e5)!; py = xy(row[4], 1e5)!;
    signed(px); signed(py);
    let time = 0;
    for (let i = 5; i < row.length; i += 3) {
      const t = Math.round(row[i] * 1e4), x = xy(row[i + 1], 1e5)!, y = xy(row[i + 2], 1e5)!;
      integer(t - time); signed(x - px); signed(y - py); time = t; px = x; py = y;
    }
  }
  id = 0; for (const next of frame.gone) { signed(next - id); id = next; }
  return bytes.slice(0, at);
}

export function decodeMotion(bytes: Uint8Array): MotionFrame {
  if (bytes.byteLength < 16 || bytes.byteLength > MAX_DECODED) throw Error('Nieprawidłowa próbka ruchu');
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  const need = (count: number) => { if (at + count > bytes.byteLength) throw Error('Ucięta próbka ruchu'); };
  const integer = (max = 0xffffffff) => {
    let result = 0, factor = 1;
    for (let i = 0; i < 5; i++) { need(1); const value = bytes[at++]; result += (value & 127) * factor;
      if (!(value & 128)) { if (result > max || i > 0 && value === 0) throw Error('Nieprawidłowa liczba ruchu'); return result; } factor *= 128; }
    throw Error('Nieprawidłowa liczba ruchu');
  };
  const signed = () => { const value = integer(0x1ffffffff); return value % 2 ? -(value + 1) / 2 : value / 2; };
  const coordinate = (value: number) => { if (value < -0x80000000 || value > 0x7fffffff) throw Error('Nieprawidłowa pozycja ruchu'); return value; };
  const identity = (value: number) => { if (!uint(value)) throw Error('Nieprawidłowy identyfikator ruchu'); return value; };
  const f64 = () => { need(8); const n = data.getFloat64(at, true); at += 8; if (!Number.isFinite(n)) throw Error('Nieprawidłowa liczba w ruchu'); return n; };
  const time = f64(), speed = bytes[at++], serial = integer(), tick = integer(), base = integer();
  const count = integer(65535), ownCount = integer(65535), goneCount = integer(65535), rateCount = integer(65535);
  need(count * 3 + ownCount * 6 + goneCount + rateCount * 8);
  if (rateCount > ownCount || ownCount > 0 && !rateCount) throw Error('Nieprawidłowe klasy ruchu');
  const rates = Array.from({ length: rateCount }, () => { const value = f64(); if (value <= 0) throw Error('Nieprawidłowa prędkość'); return value; });
  if (![0, 1, 2, 4].includes(speed)) throw Error('Nieprawidłowa prędkość ruchu');
  const units: number[][] = [], owned: number[][] = [], gone: number[] = [];
  let id = 0, px = 0, py = 0;
  for (let i = 0; i < count; i++) { id = identity(id + signed()); px = coordinate(px + signed()); py = coordinate(py + signed()); units.push([id, px / 100, py / 100]); }
  id = 0; let seq = 0;
  for (let i = 0; i < ownCount; i++) {
    id = identity(id + signed()); seq = identity(seq + signed()); const index = integer(65535), rate = rates[index]; need(1);
    const knots = bytes[at++];
    if (!knots || knots > 25 || rate === undefined) throw Error('Nieprawidłowa trasa ruchu');
    need(2 + (knots - 1) * 3);
    px = coordinate(signed()); py = coordinate(signed());
    const row = [id, seq, rate, px / 1e5, py / 1e5];
    let previous = 0;
    for (let k = 1; k < knots; k++) { const delta = integer(65535), t = previous + delta; if (!delta || t > 65535) throw Error('Nieprawidłowy zegar trasy'); previous = t; px = coordinate(px + signed()); py = coordinate(py + signed()); row.push(t / 1e4, px / 1e5, py / 1e5); }
    owned.push(row);
  }
  id = 0; for (let i = 0; i < goneCount; i++) { id = identity(id + signed()); gone.push(id); }
  if (at !== bytes.byteLength) throw Error('Nadmiarowe dane ruchu');
  return { type: 'motion', serial, tick, time, speed, base, units, owned, gone };
}
