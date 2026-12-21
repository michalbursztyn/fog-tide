// Izolowany przekaźnik TCP: obejmuje handshake i WS, oba kierunki, kolejność bajtów.
// Nie udaje utraty datagramów: TCP ponawia je poniżej tego poziomu. Przerwa oznacza
// wstrzymanie dostarczania bajtów; rozłączenie testuje się osobnym zamknięciem gniazda.
import net from 'node:net';
import { performance } from 'node:perf_hooks';

export async function shapedLink(target) {
  let profile = {}, epoch = performance.now();
  const sockets = new Set(), pipes = new Set();
  const counts = { up: 0, down: 0, deliveredUp: 0, deliveredDown: 0, maxQueue: 0 };
  function pipe(source, destination, direction) {
    let queue = [], queued = 0, timer, due = 0, serial = 0, blocked = false, closed = false;
    const drain = () => {
      clearTimeout(timer);
      if (closed || blocked || !queue.length) return;
      const pauseStart = epoch + (profile.pauseAtMs ?? Infinity), pauseEnd = pauseStart + (profile.pauseForMs ?? 0);
      const now = performance.now(), next = Math.max(queue[0].at, now >= pauseStart && now < pauseEnd ? pauseEnd : 0);
      if (next > now + 1) { timer = setTimeout(drain, next - now); return; }
      const item = queue.shift(); queued -= item.data.length;
      if (queued < 32 * 1024 && source.isPaused()) source.resume();
      counts[direction === 'up' ? 'deliveredUp' : 'deliveredDown'] += item.data.length;
      blocked = !destination.write(item.data);
      if (!blocked) drain();
    };
    const entry = { reset() { counts.maxQueue = Math.max(counts.maxQueue, queued); due = performance.now(); for (const item of queue) item.at = due; drain(); }, close() { closed = true; clearTimeout(timer); queue = []; queued = 0; } };
    pipes.add(entry);
    destination.on('drain', () => { blocked = false; drain(); });
    source.on('data', data => {
      counts[direction] += data.length;
      const rate = profile.bytesPerSecond ?? 0, chunk = rate ? 1024 : data.length;
      for (let i = 0; i < data.length; i += chunk) {
        const part = data.subarray(i, i + chunk);
        // Stały wzór jittera, bez Math.random. TCP zachowuje kolejność.
        const jitter = (profile.jitterMs ?? 0) * ([0, .7, -.5, 1, -.8, .3][serial++ % 6]);
        due = Math.max(due, performance.now() + (profile.latencyMs ?? 0) + jitter) + (rate ? part.length * 1000 / rate : 0);
        queue.push({ at: due, data: part }); queued += part.length;
        counts.maxQueue = Math.max(counts.maxQueue, queued);
      }
      if (queued > 64 * 1024) source.pause();
      if (queued > 8 * 1024 * 1024) { source.destroy(Error('Test link exceeded 8 MiB')); return; }
      drain();
    });
    source.on('close', () => { entry.close(); pipes.delete(entry); destination.destroy(); });
  }
  const server = net.createServer(client => {
    const remote = net.connect({ host: '127.0.0.1', port: Number(new URL(target).port) });
    sockets.add(client); sockets.add(remote);
    for (const socket of [client, remote]) {
      socket.setNoDelay(true);
      socket.on('error', () => socket.destroy());
      socket.on('close', () => sockets.delete(socket));
    }
    pipe(client, remote, 'up'); pipe(remote, client, 'down');
  });
  await new Promise((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', ok); });
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    configure(next = {}) { profile = next; epoch = performance.now(); for (const key of Object.keys(counts)) counts[key] = 0; for (const p of pipes) p.reset(); },
    stats: () => ({ ...counts }),
    disconnect() { for (const socket of sockets) socket.destroy(); },
    async close() { for (const p of pipes) p.close(); for (const socket of sockets) socket.destroy(); await new Promise(ok => server.close(ok)); },
  };
}
