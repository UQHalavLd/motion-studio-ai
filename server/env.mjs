import fs from 'node:fs';
import path from 'node:path';

export const ROOT = process.cwd();
export const DATA_DIR = path.join(ROOT, 'data');
export const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
export const SETTINGS_PATH = path.join(DATA_DIR, 'settings.json');
export const ENV_PATH = path.join(ROOT, '.env');

fs.mkdirSync(PROJECTS_DIR, { recursive: true });

export function loadEnvFile() {
  if (!fs.existsSync(ENV_PATH)) return;
  const content = fs.readFileSync(ENV_PATH, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile();

export function readSettings() {
  const defaults = {
    geminiApiKey: '',
    evrenApiKeys: [],
    colabAdcJson: '',
    defaultEngine: 'cloud', // 'cloud' | 'colab' | 'local'
    colabGpu: 'T4', // 'T4' | 'CPU'
    keepVmAlive: false,
    previewSeconds: 8,
  };
  if (!fs.existsSync(SETTINGS_PATH)) return defaults;
  try {
    return { ...defaults, ...JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8')) };
  } catch {
    return defaults;
  }
}

export function writeSettings(patch) {
  const next = { ...readSettings(), ...patch };
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

export function getGeminiApiKey() {
  const s = readSettings();
  return (s.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
}

export function getEvrenBaseUrl() {
  return (process.env.EVREN_LLM_BASE_URL || 'https://evren-llmapi.ssyz.org.tr/v1').replace(/\/+$/, '');
}

export function getEvrenApiKeys() {
  const s = readSettings();
  const fromSettings = Array.isArray(s.evrenApiKeys)
    ? s.evrenApiKeys
    : typeof s.evrenApiKeys === 'string'
      ? s.evrenApiKeys.split(/[\s,;\n\r]+/)
      : [];
  const fromEnv = (process.env.EVREN_LLM_API_KEYS || '').split(/[\s,;\n\r]+/);
  const source = fromSettings.some((k) => String(k || '').trim())
    ? [...fromSettings, ...fromEnv]
    : fromEnv;
  const seen = new Set();
  const result = [];
  for (const raw of source) {
    const k = String(raw || '').trim();
    if (k && !seen.has(k)) {
      seen.add(k);
      result.push(k);
    }
  }
  return result;
}

export function getColabAdcPath() {
  const s = readSettings();
  const raw = (s.colabAdcJson || process.env.COLAB_ADC_JSON || '').trim();
  if (!raw) return null;
  const adcPath = path.join(DATA_DIR, 'colab_adc.json');
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(adcPath, raw, 'utf8');
    return adcPath;
  } catch {
    return null;
  }
}

export function maskSecret(secret) {
  if (!secret) return '';
  if (secret.length <= 10) return '••••••';
  return `${secret.slice(0, 6)}••••••${secret.slice(-4)}`;
}
