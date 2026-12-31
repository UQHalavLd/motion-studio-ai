import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getColabAuthStatus } from './colab-runner.mjs';
import { writeSettings } from './env.mjs';

const REDIRECT_URI = 'http://127.0.0.1:8085/';
const SCOPES = [
  'openid',
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/cloud-platform',
  'https://www.googleapis.com/auth/colaboratory',
  'https://www.googleapis.com/auth/drive.file',
];

const pendingFlows = new Map();

function findColabOAuthConfig() {
  // Search uv tool venvs (Render Linux) + system Python (Windows/Linux)
  const pyCode = `
import glob, json, os, sys
from pathlib import Path

candidates = []
try:
    import importlib.metadata as m
    dist = m.distribution('google-colab-cli')
    candidates.append(str(dist.locate_file('colab_cli/oauth_config.json')))
except Exception:
    pass

home = str(Path.home())
for pat in [
    os.path.join(home, '.local/share/uv/tools/google-colab-cli/lib/python*/site-packages/colab_cli/oauth_config.json'),
    '/root/.local/share/uv/tools/google-colab-cli/lib/python*/site-packages/colab_cli/oauth_config.json',
    os.path.join(home, 'AppData/Local/Programs/Python/*/Lib/site-packages/colab_cli/oauth_config.json'),
    '/usr/local/lib/python*/dist-packages/colab_cli/oauth_config.json',
    '/usr/lib/python*/dist-packages/colab_cli/oauth_config.json',
]:
    candidates.extend(glob.glob(pat))

for c in candidates:
    p = Path(c)
    if p.is_file():
        print(p.read_text(encoding='utf-8'))
        sys.exit(0)
sys.exit(1)
`;
  const res = spawnSync('python', ['-c', pyCode], {
    encoding: 'utf8',
    timeout: 10000,
  });
  if (res.status !== 0 || !res.stdout.trim()) {
    // Also try python3 explicitly
    const res3 = spawnSync('python3', ['-c', pyCode], {
      encoding: 'utf8',
      timeout: 10000,
    });
    if (res3.status !== 0 || !res3.stdout.trim()) {
      throw new Error('colab_cli/oauth_config.json bulunamadı.');
    }
    return JSON.parse(res3.stdout);
  }
  return JSON.parse(res.stdout);
}

function getOAuthClient() {
  const cfg = findColabOAuthConfig();
  const block = cfg.installed || cfg.web || cfg;
  const clientId = block.client_id;
  const clientSecret = block.client_secret;
  if (!clientId || !clientSecret) {
    throw new Error('OAuth config içinde client_id veya client_secret eksik.');
  }
  return { clientId, clientSecret };
}

function base64url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function startColabOAuth() {
  const { clientId } = getOAuthClient();
  const state = base64url(crypto.randomBytes(18));
  const codeVerifier = base64url(crypto.randomBytes(32));
  const codeChallenge = base64url(
    crypto.createHash('sha256').update(codeVerifier).digest(),
  );

  // Clean expired flows (>15 min)
  const now = Date.now();
  for (const [k, v] of pendingFlows.entries()) {
    if (now - v.createdAt > 15 * 60 * 1000) pendingFlows.delete(k);
  }
  pendingFlows.set(state, { codeVerifier, createdAt: now });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    scope: SCOPES.join(' '),
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    state,
  });

  return {
    authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    state,
    redirectUri: REDIRECT_URI,
  };
}

function extractAuthCode(input) {
  const s = String(input || '').trim();
  if (!s) return { code: null, state: null };
  if (s.startsWith('http://') || s.startsWith('https://')) {
    try {
      const u = new URL(s);
      return {
        code: u.searchParams.get('code'),
        state: u.searchParams.get('state'),
      };
    } catch {
      return { code: null, state: null };
    }
  }
  // Maybe user pasted just the query string or bare code
  if (s.includes('code=')) {
    const u = new URL(`http://127.0.0.1/?${s.replace(/^\?/, '')}`);
    return {
      code: u.searchParams.get('code'),
      state: u.searchParams.get('state'),
    };
  }
  return { code: s, state: null };
}

export async function finishColabOAuth({ callbackInput, state }) {
  const parsed = extractAuthCode(callbackInput);
  const code = parsed.code;
  const resolvedState = parsed.state || state;
  if (!code) {
    throw new Error('Geçerli bir Google yönlendirme linki veya authorization code bulunamadı.');
  }

  const flow = resolvedState ? pendingFlows.get(resolvedState) : null;
  if (!flow) {
    throw new Error('OAuth oturumu bulunamadı veya süresi doldu. Lütfen 1. adımı tekrar başlat.');
  }
  pendingFlows.delete(resolvedState);

  const { clientId, clientSecret } = getOAuthClient();
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    code,
    code_verifier: flow.codeVerifier,
    grant_type: 'authorization_code',
    redirect_uri: REDIRECT_URI,
  });

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(15000),
  });
  const tokenJson = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenJson.refresh_token) {
    throw new Error(
      tokenJson.error_description ||
        tokenJson.error ||
        'Google token alınamadı (refresh_token eksik). Tekrar izin vermeyi dene.',
    );
  }

  const adcObj = {
    type: 'authorized_user',
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: tokenJson.refresh_token,
  };
  const adcJson = JSON.stringify(adcObj, null, 2);
  writeSettings({ colabAdcJson: adcJson, defaultEngine: 'colab' });

  // Also ensure file exists immediately before calling whoami
  const status = getColabAuthStatus();
  return {
    ok: true,
    status,
    adcJson: JSON.stringify(adcObj), // compact 1-line JSON easy to paste in Render env vars
  };
}
