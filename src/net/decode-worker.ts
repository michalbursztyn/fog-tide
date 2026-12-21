import { decodeFrame, type WirePayload } from './decode-frame';

const scope = globalThis as unknown as { postMessage(value: unknown): void; onmessage: ((event: MessageEvent<{ id: number; payload: WirePayload }>) => void) | null };
scope.onmessage = event => {
  const { id, payload } = event.data;
  void decodeFrame(payload, true).then(frame => scope.postMessage({ id, frame }), () => scope.postMessage({ id, error: true }));
};
scope.postMessage({ ready: typeof DecompressionStream === 'function' });
