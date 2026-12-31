#!/usr/bin/env node
/**
 * Motion Studio AI — Multi-Project Prompt-to-Video Server
 * Pure Node.js HTTP + SSE server with HTTP Range streaming for videos.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { extractArchiveToDir, isArchiveFile } from './archive.mjs';
import { finishColabOAuth, startColabOAuth } from './colab-auth.mjs';
import { buildColabNotebook, createProjectAssetsZip } from './colab-export.mjs';
import {
  getColabAuthStatus,
  renderLocal,
  renderOnColab,
  stopActiveJob,
  transcribeOnColab,
} from './colab-runner.mjs';
import { renderWithFfmpeg, stopFfmpegRender } from './ffmpeg-render.mjs';
import {
  PROJECTS_DIR,
  ROOT,
  getColabAdcPath,
  getEvrenApiKeys,
  getGeminiApiKey,
  maskSecret,
  readSettings,
  writeSettings,
} from './env.mjs';
import { generateStoryboard, sanitizeStoryboard } from './gemini.mjs';
import {
  classifyFile,
  getMediaDurationSec,
  isFfmpegAvailable,
  trimSilenceAndPrepareAudio,
} from './media.mjs';
import { analyzeReferenceVideo } from './reference.mjs';
import { TEMPLATES, getTemplateById } from './templates.mjs';

const PORT = Number(process.env.PORT || 4321);
const HOST = process.env.HOST || '0.0.0.0';
const WEB_INDEX = path.join(ROOT, 'web', 'index.html');

const sseClients = new Set();
const logs = [];

const jobState = {
  running: false,
  type: null, // 'preview' | 'full' | 'transcribe' | 'audio'
  projectId: null,
  phase: 'idle',
  pct: 0,
  message: 'Hazır',
  error: null,
};

function addLog(msg, projectId = null) {
  const ts = new Date().toLocaleTimeString('tr-TR', { hour12: false });
  const line = `[${ts}] ${msg}`;
  logs.push({ ts, line, projectId });
  if (logs.length > 200) logs.splice(0, logs.length - 200);
  broadcast({ type: 'log', entry: { ts, line, projectId } });
}

function setJob(patch) {
  Object.assign(jobState, patch);
  broadcast({ type: 'job', job: { ...jobState } });
}

function broadcast(payload) {
  const data = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(data);
    } catch {
      sseClients.delete(res);
    }
  }
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 5 * 1024 * 1024) {
        req.destroy();
        reject(new Error('JSON gövdesi çok büyük'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Geçersiz JSON'));
      }
    });
    req.on('error', reject);
  });
}

function safeId(id) {
  return String(id || '').replace(/[^a-zA-Z0-9_-]/g, '');
}

function safeFilename(name) {
  const base = path.basename(String(name || 'file'));
  const ext = path.extname(base).toLowerCase().replace(/[^a-z0-9.]/g, '');
  const stem = base
    .slice(0, base.length - path.extname(base).length)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 60) || 'dosya';
  return `${stem}${ext}`;
}

function projectDir(id) {
  return path.join(PROJECTS_DIR, safeId(id));
}

function metaPath(id) {
  return path.join(projectDir(id), 'project.json');
}

function loadProject(id) {
  const p = metaPath(id);
  if (!fs.existsSync(p)) return null;
  const meta = JSON.parse(fs.readFileSync(p, 'utf8'));
  const pDir = projectDir(id);
  const scenesPath = path.join(pDir, 'scenes.json');
  const previewPath = path.join(pDir, 'renders', 'preview.mp4');
  const finalPath = path.join(pDir, 'renders', 'final.mp4');
  const txtPath = path.join(pDir, 'transcript.txt');

  meta.storyboard = fs.existsSync(scenesPath)
    ? JSON.parse(fs.readFileSync(scenesPath, 'utf8'))
    : null;
  meta.transcriptText = fs.existsSync(txtPath)
    ? fs.readFileSync(txtPath, 'utf8')
    : '';
  const refPath = path.join(pDir, 'reference', 'reference.json');
  if (fs.existsSync(refPath)) {
    try {
      const refData = JSON.parse(fs.readFileSync(refPath, 'utf8'));
      const stamp = Math.floor(fs.statSync(refPath).mtimeMs);
      meta.referenceStyle = {
        ...refData,
        frameUrls: (refData.frames || []).map(
          (f) => `/api/projects/${meta.id}/media/reference/${encodeURIComponent(f)}?t=${stamp}`,
        ),
      };
    } catch {
      meta.referenceStyle = null;
    }
  } else {
    meta.referenceStyle = null;
  }
  meta.renders = {
    preview: fs.existsSync(previewPath)
      ? {
          url: `/api/projects/${meta.id}/media/renders/preview.mp4?t=${Math.floor(fs.statSync(previewPath).mtimeMs)}`,
          sizeMB: Number((fs.statSync(previewPath).size / (1024 * 1024)).toFixed(2)),
          updatedAt: fs.statSync(previewPath).mtime.toISOString(),
        }
      : null,
    final: fs.existsSync(finalPath)
      ? {
          url: `/api/projects/${meta.id}/media/renders/final.mp4?t=${Math.floor(fs.statSync(finalPath).mtimeMs)}`,
          sizeMB: Number((fs.statSync(finalPath).size / (1024 * 1024)).toFixed(2)),
          updatedAt: fs.statSync(finalPath).mtime.toISOString(),
        }
      : null,
  };
  return meta;
}

function saveProject(meta) {
  const pDir = projectDir(meta.id);
  fs.mkdirSync(path.join(pDir, 'uploads'), { recursive: true });
  fs.mkdirSync(path.join(pDir, 'audio'), { recursive: true });
  fs.mkdirSync(path.join(pDir, 'renders'), { recursive: true });
  const toSave = { ...meta };
  delete toSave.storyboard;
  delete toSave.renders;
  delete toSave.transcriptText;
  delete toSave.referenceStyle;
  toSave.updatedAt = new Date().toISOString();
  fs.writeFileSync(metaPath(meta.id), JSON.stringify(toSave, null, 2), 'utf8');
  return loadProject(meta.id);
}

function listProjects() {
  fs.mkdirSync(PROJECTS_DIR, { recursive: true });
  const entries = fs.readdirSync(PROJECTS_DIR, { withFileTypes: true });
  const items = [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const p = loadProject(e.name);
    if (p) items.push(p);
  }
  return items.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

const MIME_MAP = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
};

function streamMediaWithRange(req, res, filePath) {
  if (!fs.existsSync(filePath)) {
    sendJson(res, 404, { error: 'Dosya bulunamadı' });
    return;
  }
  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_MAP[ext] || 'application/octet-stream';
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
    if (isNaN(start) || start >= stat.size || end >= stat.size || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Content-Length': stat.size,
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-cache',
  });
  fs.createReadStream(filePath).pipe(res);
}

let cachedColabStatus = null;
let cachedColabAt = 0;
function getCachedColabStatus(force = false) {
  const now = Date.now();
  if (!force && cachedColabStatus && now - cachedColabAt < 30_000) {
    return cachedColabStatus;
  }
  cachedColabStatus = getColabAuthStatus();
  cachedColabAt = now;
  return cachedColabStatus;
}

const server = http.createServer(async (req, res) => {
  const parsed = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const pathname = parsed.pathname;
  const method = req.method || 'GET';

  try {
    // CORS preflight for convenience
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-File-Name');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    if (method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    // Serve UI (no-cache so deploys show immediately)
    if (method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
      const html = fs.readFileSync(WEB_INDEX, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        Pragma: 'no-cache',
        Expires: '0',
      });
      res.end(html);
      return;
    }

    // SSE Events
    if (method === 'GET' && pathname === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write(`data: ${JSON.stringify({ type: 'init', job: jobState, logs: logs.slice(-60) })}\n\n`);
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }

    // Health
    if (method === 'GET' && pathname === '/api/health') {
      const force = parsed.searchParams.get('force') === '1';
      const geminiKey = getGeminiApiKey();
      const evrenKeys = getEvrenApiKeys();
      const colab = getCachedColabStatus(force);
      sendJson(res, 200, {
        ok: true,
        uiVersion: '4.0-video-editor',
        node: process.version,
        ffmpeg: isFfmpegAvailable(),
        gemini: { configured: Boolean(geminiKey), masked: maskSecret(geminiKey) },
        evren: {
          configured: evrenKeys.length > 0,
          keyCount: evrenKeys.length,
          masked: evrenKeys.map(maskSecret),
        },
        colab: { ...colab, notebookExportReady: true },
        job: jobState,
      });
      return;
    }

    // Templates
    if (method === 'GET' && pathname === '/api/templates') {
      sendJson(res, 200, { templates: TEMPLATES });
      return;
    }

    // Settings
    if (method === 'GET' && pathname === '/api/settings') {
      const s = readSettings();
      const effectiveKey = getGeminiApiKey();
      const evrenKeys = getEvrenApiKeys();
      sendJson(res, 200, {
        defaultEngine: s.defaultEngine,
        colabGpu: s.colabGpu,
        keepVmAlive: s.keepVmAlive,
        previewSeconds: s.previewSeconds,
        geminiConfigured: Boolean(effectiveKey),
        geminiMasked: maskSecret(effectiveKey),
        evrenConfigured: evrenKeys.length > 0,
        evrenKeyCount: evrenKeys.length,
        evrenMasked: evrenKeys.map(maskSecret),
        colabAdcConfigured: Boolean(getColabAdcPath()),
      });
      return;
    }
    if (method === 'POST' && pathname === '/api/settings') {
      const body = await readJsonBody(req);
      const patch = {};
      if (typeof body.geminiApiKey === 'string' && body.geminiApiKey.trim()) {
        patch.geminiApiKey = body.geminiApiKey.trim();
      }
      if (typeof body.colabAdcJson === 'string' && body.colabAdcJson.trim()) {
        patch.colabAdcJson = body.colabAdcJson.trim();
        cachedColabStatus = null;
      }
      if (body.evrenApiKeys !== undefined) {
        const parsedKeys = Array.isArray(body.evrenApiKeys)
          ? body.evrenApiKeys
          : String(body.evrenApiKeys || '').split(/[\s,;\n\r]+/);
        const cleaned = parsedKeys.map((k) => String(k || '').trim()).filter(Boolean);
        if (cleaned.length > 0) patch.evrenApiKeys = cleaned;
      }
      if (body.defaultEngine === 'cloud' || body.defaultEngine === 'colab' || body.defaultEngine === 'local') {
        patch.defaultEngine = body.defaultEngine;
      }
      if (body.colabGpu === 'T4' || body.colabGpu === 'CPU') {
        patch.colabGpu = body.colabGpu;
      }
      if (typeof body.keepVmAlive === 'boolean') {
        patch.keepVmAlive = body.keepVmAlive;
      }
      if (Number.isFinite(Number(body.previewSeconds))) {
        patch.previewSeconds = Math.max(4, Math.min(20, Math.round(Number(body.previewSeconds))));
      }
      const next = writeSettings(patch);
      const effectiveKey = getGeminiApiKey();
      const evrenKeys = getEvrenApiKeys();
      sendJson(res, 200, {
        defaultEngine: next.defaultEngine,
        colabGpu: next.colabGpu,
        keepVmAlive: next.keepVmAlive,
        previewSeconds: next.previewSeconds,
        geminiConfigured: Boolean(effectiveKey),
        geminiMasked: maskSecret(effectiveKey),
        evrenConfigured: evrenKeys.length > 0,
        evrenKeyCount: evrenKeys.length,
        evrenMasked: evrenKeys.map(maskSecret),
        colabAdcConfigured: Boolean(getColabAdcPath()),
      });
      return;
    }

    // Built-in Google Colab OAuth2 (PKCE) inside the website
    if (method === 'POST' && pathname === '/api/colab/oauth/start') {
      const flow = startColabOAuth();
      sendJson(res, 200, flow);
      return;
    }
    if (method === 'POST' && pathname === '/api/colab/oauth/finish') {
      const body = await readJsonBody(req);
      const out = await finishColabOAuth({
        callbackInput: body.callbackInput,
        state: body.state,
      });
      cachedColabStatus = null;
      const colab = getCachedColabStatus(true);
      addLog(`Google Colab hesabı bağlandı: ${colab.email || 'ok'}`, null);
      sendJson(res, 200, { ok: true, colab, adcJson: out.adcJson });
      return;
    }

    // Stop active job
    if (method === 'POST' && pathname === '/api/jobs/stop') {
      stopFfmpegRender();
      stopActiveJob({ onLog: (m) => addLog(m, jobState.projectId) });
      setJob({ running: false, phase: 'stopped', message: 'Durduruldu', error: null });
      sendJson(res, 200, { ok: true, job: jobState });
      return;
    }

    // List Projects
    if (method === 'GET' && pathname === '/api/projects') {
      sendJson(res, 200, { projects: listProjects() });
      return;
    }

    // Create Project
    if (method === 'POST' && pathname === '/api/projects') {
      const body = await readJsonBody(req);
      const id = `proj-${crypto.randomBytes(4).toString('hex')}`;
      const template = getTemplateById(body.templateId);
      const meta = {
        id,
        title: String(body.title || 'Yeni Proje').trim().slice(0, 80),
        templateId: template.id,
        prompt: String(body.prompt || '').trim(),
        durationSec: Number(body.durationSec) || 20,
        status: 'draft', // 'draft' | 'planned' | 'preview_ready' | 'done'
        files: [],
        audioInfo: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const saved = saveProject(meta);
      addLog(`Yeni proje oluşturuldu: ${saved.title}`, saved.id);
      sendJson(res, 201, { project: saved });
      return;
    }

    // Project sub-routes
    const projMatch = pathname.match(/^\/api\/projects\/([^/]+)(?:\/(.*))?$/);
    if (projMatch) {
      const id = safeId(projMatch[1]);
      const rest = projMatch[2] || '';
      const project = loadProject(id);
      if (!project) {
        sendJson(res, 404, { error: 'Proje bulunamadı' });
        return;
      }

      // GET project
      if (method === 'GET' && !rest) {
        sendJson(res, 200, { project });
        return;
      }

      // PATCH project
      if (method === 'PATCH' && !rest) {
        const body = await readJsonBody(req);
        if (typeof body.title === 'string') project.title = body.title.trim().slice(0, 80) || project.title;
        if (typeof body.templateId === 'string') project.templateId = getTemplateById(body.templateId).id;
        if (typeof body.prompt === 'string') project.prompt = body.prompt;
        if (Number.isFinite(Number(body.durationSec))) {
          project.durationSec = Math.max(8, Math.min(600, Number(body.durationSec)));
        }
        const saved = saveProject(project);
        sendJson(res, 200, { project: saved });
        return;
      }

      // DELETE project
      if (method === 'DELETE' && !rest) {
        fs.rmSync(projectDir(id), { recursive: true, force: true });
        addLog(`Proje silindi: ${project.title}`, id);
        sendJson(res, 200, { ok: true });
        return;
      }

      // UPLOAD file (binary stream with X-File-Name header) — auto-extracts .rar & .zip archives!
      if (method === 'POST' && rest === 'upload') {
        const rawName = decodeURIComponent(String(req.headers['x-file-name'] || 'upload.bin'));
        const safe = `${Date.now().toString(36)}_${safeFilename(rawName)}`;
        const uploadsDir = path.join(projectDir(id), 'uploads');
        fs.mkdirSync(uploadsDir, { recursive: true });
        const dest = path.join(uploadsDir, safe);

        await new Promise((resolve, reject) => {
          const ws = fs.createWriteStream(dest);
          req.pipe(ws);
          ws.on('finish', resolve);
          ws.on('error', reject);
          req.on('error', reject);
        });

        if (isArchiveFile(rawName)) {
          addLog(`Arşiv açılıyor: ${path.basename(rawName)}...`, id);
          try {
            const { extractedFiles, skippedCount } = await extractArchiveToDir(dest, uploadsDir);
            try { fs.unlinkSync(dest); } catch {}
            project.files = [...(project.files || []), ...extractedFiles];
            const saved = saveProject(project);
            addLog(
              `Arşiv çıkartıldı: ${extractedFiles.length} dosya eklendi${skippedCount ? ` (${skippedCount} desteklenmeyen atlandı)` : ''}.`,
              id,
            );
            sendJson(res, 201, {
              archive: true,
              extractedCount: extractedFiles.length,
              skippedCount,
              files: extractedFiles,
              project: saved,
            });
          } catch (err) {
            try { fs.unlinkSync(dest); } catch {}
            sendJson(res, 400, { error: `Arşiv açılamadı: ${err.message}` });
          }
          return;
        }

        const stat = fs.statSync(dest);
        const kind = classifyFile(safe);
        const durationSec = kind === 'audio' || kind === 'video' ? getMediaDurationSec(dest) : null;
        const entry = {
          filename: safe,
          originalName: path.basename(rawName),
          kind,
          sizeMB: Number((stat.size / (1024 * 1024)).toFixed(2)),
          durationSec,
          uploadedAt: new Date().toISOString(),
        };
        project.files = [...(project.files || []), entry];
        const saved = saveProject(project);
        addLog(`Dosya yüklendi: ${entry.originalName} (${entry.sizeMB} MB)`, id);
        sendJson(res, 201, { archive: false, file: entry, project: saved });
        return;
      }

      // REFERENCE VIDEO: YouTube URL analysis
      if (method === 'POST' && rest === 'reference/youtube') {
        const body = await readJsonBody(req);
        const youtubeUrl = String(body.url || '').trim();
        if (!youtubeUrl) {
          sendJson(res, 400, { error: 'YouTube linki boş olamaz.' });
          return;
        }
        const ref = await analyzeReferenceVideo({
          projectDir: projectDir(id),
          youtubeUrl,
          onLog: (m) => addLog(m, id),
        });
        if (ref.recommendedTemplateId && body.applyTemplate !== false) {
          project.templateId = ref.recommendedTemplateId;
          saveProject(project);
        }
        const saved = loadProject(id);
        addLog(`Örnek video analizi tamamlandı (${ref.analyzedBy}, ${ref.frames.length} kare).`, id);
        sendJson(res, 200, { reference: ref, project: saved });
        return;
      }

      // REFERENCE VIDEO: Local video upload & analysis
      if (method === 'POST' && rest === 'reference/upload') {
        const rawName = decodeURIComponent(String(req.headers['x-file-name'] || 'reference.mp4'));
        const refDir = path.join(projectDir(id), 'reference');
        fs.mkdirSync(refDir, { recursive: true });
        const tempPath = path.join(refDir, `upload_${safeFilename(rawName)}`);

        await new Promise((resolve, reject) => {
          const ws = fs.createWriteStream(tempPath);
          req.pipe(ws);
          ws.on('finish', resolve);
          ws.on('error', reject);
          req.on('error', reject);
        });

        try {
          const ref = await analyzeReferenceVideo({
            projectDir: projectDir(id),
            localVideoPath: tempPath,
            onLog: (m) => addLog(m, id),
          });
          if (ref.recommendedTemplateId) {
            project.templateId = ref.recommendedTemplateId;
            saveProject(project);
          }
          const saved = loadProject(id);
          addLog(`Yerel örnek video analiz edildi (${ref.analyzedBy}, ${ref.frames.length} kare).`, id);
          sendJson(res, 200, { reference: ref, project: saved });
        } catch (err) {
          try { fs.unlinkSync(tempPath); } catch {}
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      // DELETE REFERENCE VIDEO
      if (method === 'DELETE' && rest === 'reference') {
        fs.rmSync(path.join(projectDir(id), 'reference'), { recursive: true, force: true });
        addLog('Örnek video stili kaldırıldı.', id);
        sendJson(res, 200, { project: loadProject(id) });
        return;
      }

      // DELETE file
      const delFileMatch = rest.match(/^files\/([^/]+)$/);
      if (method === 'DELETE' && delFileMatch) {
        const fname = path.basename(decodeURIComponent(delFileMatch[1]));
        const target = path.join(projectDir(id), 'uploads', fname);
        if (fs.existsSync(target)) fs.unlinkSync(target);
        project.files = (project.files || []).filter((f) => f.filename !== fname);
        const saved = saveProject(project);
        sendJson(res, 200, { project: saved });
        return;
      }

      // PREPARE AUDIO (trim >0.3s silences + optional Colab Whisper transcribe)
      if (method === 'POST' && rest === 'prepare-audio') {
        if (jobState.running) {
          sendJson(res, 409, { error: 'Şu anda başka bir işlem çalışıyor.' });
          return;
        }
        const body = await readJsonBody(req);
        const sourceFile = (project.files || []).find(
          (f) => f.filename === body.filename || f.kind === 'audio' || f.kind === 'video',
        );
        if (!sourceFile) {
          sendJson(res, 400, { error: 'Projede ses veya video dosyası bulunamadı.' });
          return;
        }

        const inputPath = path.join(projectDir(id), 'uploads', sourceFile.filename);
        const outM4a = path.join(projectDir(id), 'audio', 'speech_trimmed.m4a');
        const outMp3 = path.join(projectDir(id), 'audio', 'speech_for_whisper.mp3');
        const withColabTranscribe = Boolean(body.transcribe);

        setJob({
          running: true,
          type: 'audio',
          projectId: id,
          phase: 'trimming',
          pct: 15,
          message: 'Sessizlikler kesiliyor (>0.3s)...',
          error: null,
        });

        // Respond immediately and run async, streaming updates over SSE
        sendJson(res, 202, { ok: true, started: true });

        (async () => {
          try {
            const info = trimSilenceAndPrepareAudio({
              inputPath,
              outputM4aPath: outM4a,
              outputWhisperMp3Path: outMp3,
              onLog: (m) => addLog(m, id),
            });

            const pLatest = loadProject(id);
            pLatest.audioInfo = {
              sourceFilename: sourceFile.filename,
              trimmedAudioFile: 'project_assets/speech_trimmed.m4a',
              ...info,
            };
            pLatest.durationSec = Math.max(8, Math.round(info.trimmedDurationSec));
            saveProject(pLatest);

            if (withColabTranscribe) {
              setJob({
                phase: 'transcribing',
                pct: 45,
                message: 'Colab Whisper transkripsiyon çalışıyor...',
              });
              const s = readSettings();
              await transcribeOnColab({
                projectId: id,
                mp3Path: outMp3,
                gpu: s.colabGpu,
                keepVmAlive: s.keepVmAlive,
                onLog: (m) => addLog(m, id),
              });
            }

            setJob({
              running: false,
              phase: 'done',
              pct: 100,
              message: `Ses hazır (${info.trimmedDurationSec.toFixed(1)}s, ${info.silenceCount} boşluk kesildi)`,
              error: null,
            });
            broadcast({ type: 'project-updated', projectId: id });
          } catch (err) {
            addLog(`Ses hazırlama hatası: ${err.message}`, id);
            setJob({
              running: false,
              phase: 'error',
              pct: 0,
              message: err.message,
              error: err.message,
            });
          }
        })();
        return;
      }

      // PLAN STORYBOARD via Gemini
      if (method === 'POST' && rest === 'plan') {
        const body = await readJsonBody(req);
        if (typeof body.prompt === 'string') project.prompt = body.prompt;
        if (typeof body.templateId === 'string') project.templateId = getTemplateById(body.templateId).id;
        if (Number.isFinite(Number(body.durationSec))) {
          project.durationSec = Math.max(8, Math.min(600, Number(body.durationSec)));
        }

        const pDir = projectDir(id);
        const imageFiles = (project.files || []).filter((f) => f.kind === 'image');
        const textAttachments = (project.files || [])
          .filter((f) => f.kind === 'text')
          .map((f) => {
            try {
              const fp = path.join(pDir, 'uploads', f.filename);
              return { originalName: f.originalName, content: fs.readFileSync(fp, 'utf8') };
            } catch {
              return null;
            }
          })
          .filter(Boolean);

        const audioFile = project.audioInfo?.trimmedAudioFile || undefined;
        const durationSec = project.audioInfo?.trimmedDurationSec || project.durationSec || 20;

        addLog(`Gemini sahne planı oluşturuluyor (${project.templateId}, ${Math.round(durationSec)}s)...`, id);

        const result = await generateStoryboard({
          projectId: id,
          projectTitle: project.title,
          prompt: project.prompt,
          templateId: project.templateId,
          durationSec,
          transcriptText: project.transcriptText || '',
          textAttachments,
          uploadedFiles: project.files || [],
          imageFiles,
          audioFile,
          referenceStyle: project.referenceStyle || null,
          previousPlan: body.revisionFeedback ? project.storyboard : null,
          revisionFeedback: body.revisionFeedback || '',
        });

        fs.writeFileSync(
          path.join(pDir, 'scenes.json'),
          JSON.stringify(result.storyboard, null, 2),
          'utf8',
        );
        project.status = 'planned';
        project.lastPlanMeta = {
          provider: result.provider,
          model: result.model,
          warning: result.warning,
          generatedAt: new Date().toISOString(),
        };
        const saved = saveProject(project);
        const clipCount = (result.storyboard.clips || result.storyboard.scenes || []).length;
        addLog(
          `Kurgu hazır: ${clipCount} klip (${result.provider}/${result.model})`,
          id,
        );
        sendJson(res, 200, { project: saved, planMeta: result });
        return;
      }

      // UPDATE CLIPS / COLOR GRADE / ATMOSPHERE / MUSIC manually
      if (method === 'PUT' && (rest === 'scenes' || rest === 'edit')) {
        const body = await readJsonBody(req);
        const template = getTemplateById(project.templateId);
        const current = project.storyboard || {};
        const rawClips = Array.isArray(body.clips)
          ? body.clips
          : Array.isArray(body.scenes)
            ? body.scenes
            : current.clips || [];
        const totalDur = Math.max(
          5,
          rawClips.reduce((acc, c) => acc + (Number(c.durationInFrames) || 90) / (template.fps || 30), 0),
        );
        const sanitized = sanitizeStoryboard(
          {
            title: project.title,
            colorGrade: body.colorGrade || current.colorGrade,
            atmosphere: body.atmosphere ?? current.atmosphere,
            musicMood: body.musicMood ?? current.musicMood,
            clips: rawClips.map((c) => ({
              ...c,
              durationSec: (Number(c.durationInFrames) || 90) / (template.fps || 30),
            })),
          },
          {
            projectId: id,
            projectTitle: project.title,
            template,
            durationSec: totalDur,
            uploadedFiles: project.files || [],
            prompt: project.prompt || '',
            voiceoverFile: project.audioInfo?.trimmedAudioFile,
          },
        );
        fs.writeFileSync(
          path.join(projectDir(id), 'scenes.json'),
          JSON.stringify(sanitized, null, 2),
          'utf8',
        );
        const saved = saveProject(project);
        sendJson(res, 200, { project: saved });
        return;
      }

      // EXPORT COLAB NOTEBOOK (.ipynb)
      if (method === 'GET' && rest === 'export-colab') {
        if (!project.storyboard || !(project.storyboard.clips?.length || project.storyboard.scenes?.length)) {
          sendJson(res, 400, { error: 'Önce "AI ile Kurguyu Oluştur" butonuna basmalısın.' });
          return;
        }
        const s = readSettings();
        const nb = buildColabNotebook({
          project,
          storyboard: project.storyboard,
          previewSeconds: s.previewSeconds || 8,
        });
        const slug = safeFilename(project.title || project.id).replace(/\./g, '_');
        res.writeHead(200, {
          'Content-Type': 'application/x-ipynb+json; charset=utf-8',
          'Content-Disposition': `attachment; filename="${slug}-colab-render.ipynb"`,
          'Cache-Control': 'no-store',
        });
        res.end(JSON.stringify(nb, null, 2));
        return;
      }

      // EXPORT PROJECT ASSETS ZIP (images + trimmed audio for Colab notebook)
      if (method === 'GET' && rest === 'export-assets') {
        const zipOut = path.join(projectDir(id), 'assets_export.zip');
        const count = createProjectAssetsZip(id, zipOut);
        if (count === 0 || !fs.existsSync(zipOut)) {
          sendJson(res, 404, { error: 'Dışa aktarılacak görsel veya ses dosyası bulunamadı.' });
          return;
        }
        const slug = safeFilename(project.title || project.id).replace(/\./g, '_');
        const stat = fs.statSync(zipOut);
        res.writeHead(200, {
          'Content-Type': 'application/zip',
          'Content-Length': stat.size,
          'Content-Disposition': `attachment; filename="${slug}-assets.zip"`,
          'Cache-Control': 'no-store',
        });
        fs.createReadStream(zipOut).pipe(res);
        return;
      }

      // RENDER PREVIEW or FULL
      if (method === 'POST' && (rest === 'render-preview' || rest === 'render-final')) {
        if (jobState.running) {
          sendJson(res, 409, { error: 'Şu anda başka bir render işlemi çalışıyor.' });
          return;
        }
        if (!project.storyboard || !(project.storyboard.clips?.length || project.storyboard.scenes?.length)) {
          sendJson(res, 400, { error: 'Önce "AI ile Kurguyu Oluştur" butonuna basmalısın.' });
          return;
        }
        const body = await readJsonBody(req);
        const settings = readSettings();
        const mode = rest === 'render-preview' ? 'preview' : 'full';
        const engine = ['cloud', 'local', 'colab'].includes(body.engine)
          ? body.engine
          : settings.defaultEngine || 'cloud';
        const previewSeconds = Number(body.previewSeconds) || settings.previewSeconds || 8;
        const gpu = body.gpu === 'CPU' || body.gpu === 'T4' ? body.gpu : settings.colabGpu;
        const keepVmAlive =
          typeof body.keepVmAlive === 'boolean' ? body.keepVmAlive : settings.keepVmAlive;

        setJob({
          running: true,
          type: mode,
          projectId: id,
          phase: 'starting',
          pct: 4,
          message:
            mode === 'preview'
              ? `Örnek render başlatılıyor (${engine.toUpperCase()})...`
              : `Tam video render başlatılıyor (${engine.toUpperCase()})...`,
          error: null,
        });

        sendJson(res, 202, { ok: true, mode, engine });

        (async () => {
          try {
            const fn =
              engine === 'cloud'
                ? renderWithFfmpeg
                : engine === 'local'
                  ? renderLocal
                  : renderOnColab;
            const out = await fn({
              projectId: id,
              storyboard: project.storyboard,
              mode,
              previewSeconds,
              gpu,
              keepVmAlive,
              onLog: (m) => addLog(m, id),
              onProgress: ({ phase, pct, message }) => setJob({ phase, pct, message }),
            });
            const latest = loadProject(id);
            if (latest) {
              latest.status = mode === 'preview' ? 'preview_ready' : 'done';
              saveProject(latest);
            }
            setJob({
              running: false,
              phase: 'done',
              pct: 100,
              message: `${mode === 'preview' ? 'Örnek' : 'Tam video'} hazır (${out.sizeMB} MB)`,
              error: null,
            });
            broadcast({ type: 'project-updated', projectId: id });
          } catch (err) {
            addLog(`Render hatası: ${err.message}`, id);
            setJob({
              running: false,
              phase: 'error',
              pct: 0,
              message: err.message,
              error: err.message,
            });
          }
        })();
        return;
      }

      // STREAM MEDIA (uploads / renders / audio / reference)
      const mediaMatch = rest.match(/^media\/(uploads|renders|audio|reference)\/([^/]+)$/);
      if (method === 'GET' && mediaMatch) {
        const folder = mediaMatch[1];
        const fname = path.basename(decodeURIComponent(mediaMatch[2]));
        const fp = path.join(projectDir(id), folder, fname);
        streamMediaWithRange(req, res, fp);
        return;
      }
    }

    sendJson(res, 404, { error: `Bulunamadı: ${method} ${pathname}` });
  } catch (err) {
    console.error('[server error]', err);
    sendJson(res, 500, { error: err?.message || 'Sunucu hatası' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n  Motion Studio AI çalışıyor!`);
  console.log(`  Yerel adres : http://127.0.0.1:${PORT}`);
  console.log(`  Gemini API  : ${getGeminiApiKey() ? 'Hazır ✓' : 'Eksik'}`);
  console.log(`  Evren LLM   : ${getEvrenApiKeys().length > 0 ? `${getEvrenApiKeys().length} Key Hazır ✓` : 'Eksik'}`);
  console.log(`  ffmpeg      : ${isFfmpegAvailable() ? 'Hazır ✓' : 'Eksik'}\n`);
});
