#!/usr/bin/env node
/**
 * Launches Motion Studio AI server + a FREE zero-credit-card public HTTPS link
 * via Cloudflare Quick Tunnel (cloudflared).
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PORT = Number(process.env.PORT || 4321);
const ROOT = process.cwd();
const BIN_DIR = path.join(ROOT, 'data', 'bin');
const LOCAL_CF = path.join(BIN_DIR, process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');

function findCloudflared() {
  if (fs.existsSync(LOCAL_CF)) return LOCAL_CF;
  const check = spawnSync('cloudflared', ['--version'], { encoding: 'utf8' });
  if (check.status === 0) return 'cloudflared';
  const commonWin = [
    'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe',
    'C:\\Program Files\\cloudflared\\cloudflared.exe',
  ];
  for (const p of commonWin) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

async function ensureCloudflared() {
  let bin = findCloudflared();
  if (bin) return bin;

  console.log('[public] cloudflared bulunamadı, ücretsiz resmi binary indiriliyor...');
  fs.mkdirSync(BIN_DIR, { recursive: true });
  const url =
    process.platform === 'win32'
      ? 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe'
      : 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64';

  const res = await fetch(url);
  if (!res.ok) throw new Error(`cloudflared indirilemedi: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(LOCAL_CF, buf);
  if (process.platform !== 'win32') fs.chmodSync(LOCAL_CF, 0o755);
  console.log(`[public] cloudflared indirildi -> ${LOCAL_CF}`);
  return LOCAL_CF;
}

function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (Date.now() - start > timeoutMs) reject(new Error('Server timeout'));
        else setTimeout(tick, 300);
      });
    };
    tick();
  });
}

async function main() {
  const serverChild = spawn(process.execPath, [path.join(ROOT, 'server', 'index.mjs')], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
  });

  serverChild.on('exit', (code) => {
    console.log(`[public] Server kapandı (code ${code})`);
    process.exit(code ?? 0);
  });

  await waitForServer(`http://127.0.0.1:${PORT}/api/health`);

  const cf = await ensureCloudflared();
  const cfChild = spawn(
    cf,
    ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${PORT}`],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] },
  );

  let printedUrl = false;
  const onLine = (chunk) => {
    const text = chunk.toString('utf8');
    const m = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
    if (m && !printedUrl) {
      printedUrl = true;
      const publicUrl = m[0];
      fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
      fs.writeFileSync(path.join(ROOT, 'data', 'public-url.txt'), publicUrl + '\n', 'utf8');
      console.log('\n======================================================');
      console.log('  UCRETSIZ PUBLIC HTTPS LINKIN HAZIR!');
      console.log(`  LINK : ${publicUrl}`);
      console.log('======================================================\n');
    }
  };
  cfChild.stdout.on('data', onLine);
  cfChild.stderr.on('data', onLine);

  const cleanup = () => {
    try { cfChild.kill('SIGTERM'); } catch {}
    try { serverChild.kill('SIGTERM'); } catch {}
    process.exit(0);
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}

main().catch((err) => {
  console.error('[public] HATA:', err.message);
  process.exit(1);
});
