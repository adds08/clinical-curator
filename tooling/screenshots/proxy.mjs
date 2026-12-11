// Forwards container-localhost ports to the Docker host.
//
// The Flutter web bundles are built with an ABSOLUTE SERVERPOD_URL (e.g.
// http://localhost:3000/api/), which is correct for a browser on the host.
// The screenshot harness runs its browser INSIDE a container, where
// `localhost` is the container itself — every API call from the app would
// fail. This proxy listens on the baked-in ports inside the harness
// container and pipes them to the Docker host, so the app's absolute URLs
// resolve correctly without rebuilding the images.
//
// Usage: node tooling/screenshots/proxy.mjs   (start in background)
import { connect, createServer } from 'node:net';

const HOST = process.env.PROXY_TARGET_HOST ?? 'host.docker.internal';
const PORTS = (process.env.PROXY_PORTS ?? '3000,3001')
  .split(',')
  .map((p) => Number(p.trim()))
  .filter((p) => Number.isFinite(p) && p > 0);

for (const port of PORTS) {
  const server = createServer((socket) => {
    const upstream = connect(port, HOST, () => {
      socket.pipe(upstream);
      upstream.pipe(socket);
    });
    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
  });
  server.on('error', (e) => {
    console.error(`proxy :${port} failed to listen: ${e.message}`);
    process.exit(1);
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`proxy :${port} -> ${HOST}:${port}`);
  });
}