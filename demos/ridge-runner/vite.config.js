import { createWriteStream } from 'node:fs';
import { rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { defineConfig } from 'vite';

const TYPES = { 'video/mp4': 'mp4', 'video/webm': 'webm' };
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

const reply = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

/** Browsers cannot write to Documents themselves, so the local server saves recordings there. */
async function saveRecording(req, res) {
  const extension = TYPES[req.headers['content-type']];
  const sameOrigin = req.headers.origin === `http://${req.headers.host}`;
  if (req.method !== 'POST' || !extension || !sameOrigin || !LOOPBACK.has(req.socket.remoteAddress)) {
    reply(res, 403, { error: 'Not allowed' });
    return;
  }
  const stamp = new Date().toLocaleString('sv').replace(' ', '_').replaceAll(':', '-');
  const name = `ridge-runner_${stamp}.${extension}`;
  const file = join(homedir(), 'Documents', name);
  try {
    await pipeline(req, createWriteStream(file, { flags: 'wx' }));
    reply(res, 200, { name });
  } catch (err) {
    if (err.code !== 'EEXIST') await rm(file, { force: true });
    if (!res.destroyed) reply(res, 500, { error: err.message });
  }
}

const recordings = {
  name: 'recordings',
  configureServer: (server) => void server.middlewares.use('/recordings', saveRecording),
  configurePreviewServer: (server) => void server.middlewares.use('/recordings', saveRecording),
};

export default defineConfig({ plugins: [recordings] });
