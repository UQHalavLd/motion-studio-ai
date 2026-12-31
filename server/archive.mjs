import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createExtractorFromData } from 'node-unrar-js';
import { classifyFile, getMediaDurationSec } from './media.mjs';

const BLOCKED_EXTS = new Set([
  '.exe', '.bat', '.cmd', '.com', '.msi', '.ps1', '.sh', '.dll', '.so', '.dylib', '.js', '.vbs',
]);

export function isArchiveFile(filename) {
  const ext = path.extname(String(filename || '')).toLowerCase();
  return ext === '.rar' || ext === '.zip';
}

function shouldSkipEntry(entryPath) {
  const normalized = String(entryPath || '').replace(/\\/g, '/');
  if (!normalized || normalized.endsWith('/')) return true;
  if (normalized.includes('__MACOSX/') || normalized.endsWith('.DS_Store') || normalized.endsWith('Thumbs.db')) {
    return true;
  }
  const base = path.basename(normalized);
  if (!base || base.startsWith('.')) return true;
  const ext = path.extname(base).toLowerCase();
  if (BLOCKED_EXTS.has(ext)) return true;
  const kind = classifyFile(base);
  return kind === 'other';
}

function makeSafeFlatName(entryPath, index) {
  const base = path.basename(String(entryPath || 'asset'));
  const ext = path.extname(base).toLowerCase().replace(/[^a-z0-9.]/g, '');
  const stem = base
    .slice(0, base.length - path.extname(base).length)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 50) || `asset_${index + 1}`;
  return `${Date.now().toString(36)}_${index}_${stem}${ext}`;
}

function buildFileMeta(savedName, originalPath, fullPath) {
  const stat = fs.statSync(fullPath);
  const kind = classifyFile(savedName);
  const durationSec = kind === 'audio' || kind === 'video' ? getMediaDurationSec(fullPath) : null;
  return {
    filename: savedName,
    originalName: path.basename(String(originalPath || savedName).replace(/\\/g, '/')),
    kind,
    sizeMB: Number((stat.size / (1024 * 1024)).toFixed(2)),
    durationSec,
    uploadedAt: new Date().toISOString(),
  };
}

async function extractRar(archivePath, targetDir) {
  const buf = fs.readFileSync(archivePath);
  const data = Uint8Array.from(buf).buffer;
  const extractor = await createExtractorFromData({ data });
  const extracted = extractor.extract();

  const extractedFiles = [];
  let skippedCount = 0;
  let idx = 0;

  for (const file of extracted.files) {
    const header = file.fileHeader;
    if (header.flags.directory) continue;
    if (shouldSkipEntry(header.name)) {
      skippedCount++;
      continue;
    }
    if (!file.extraction) {
      skippedCount++;
      continue;
    }
    const savedName = makeSafeFlatName(header.name, idx++);
    const outPath = path.join(targetDir, savedName);
    fs.writeFileSync(outPath, Buffer.from(file.extraction));
    extractedFiles.push(buildFileMeta(savedName, header.name, outPath));
  }

  return { extractedFiles, skippedCount };
}

function extractZip(archivePath, targetDir) {
  const pyCode = `
import json, os, sys, zipfile
from pathlib import Path

archive = Path(sys.argv[1])
target = Path(sys.argv[2]).resolve()
target.mkdir(parents=True, exist_ok=True)

blocked = {'.exe','.bat','.cmd','.com','.msi','.ps1','.sh','.dll','.so','.dylib','.js','.vbs'}
allowed = {'.mp4','.mov','.mkv','.webm','.avi','.mp3','.m4a','.wav','.aac','.ogg','.flac','.png','.jpg','.jpeg','.webp','.txt','.md','.json','.csv','.srt'}

out = []
skipped = 0
with zipfile.ZipFile(archive, 'r') as zf:
    idx = 0
    for info in zf.infolist():
        name = info.filename.replace('\\\\', '/')
        if info.is_dir() or name.endswith('/') or '__MACOSX/' in name:
            continue
        base = os.path.basename(name)
        if not base or base.startswith('.') or base in ('Thumbs.db', '.DS_Store'):
            skipped += 1
            continue
        ext = os.path.splitext(base)[1].lower()
        if ext in blocked or ext not in allowed:
            skipped += 1
            continue
        stem = ''.join(c if (c.isalnum() or c in '_-') else '_' for c in os.path.splitext(base)[0])[:50] or f'asset_{idx+1}'
        safe_name = f"z_{idx}_{stem}{ext}"
        dest = (target / safe_name).resolve()
        if target not in dest.parents:
            skipped += 1
            continue
        with zf.open(info, 'r') as src, open(dest, 'wb') as dst:
            while True:
                chunk = src.read(65536)
                if not chunk:
                    break
                dst.write(chunk)
        out.append({'savedName': safe_name, 'originalPath': name})
        idx += 1

print(json.dumps({'items': out, 'skipped': skipped}, ensure_ascii=False))
`;
  const res = spawnSync('python', ['-c', pyCode, archivePath, targetDir], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  if (res.status !== 0) {
    throw new Error(`ZIP açılamadı: ${res.stderr || res.stdout}`);
  }
  const parsed = JSON.parse((res.stdout || '{}').trim());
  const extractedFiles = (parsed.items || []).map((item, i) => {
    const oldPath = path.join(targetDir, item.savedName);
    const savedName = makeSafeFlatName(item.originalPath, i);
    const newPath = path.join(targetDir, savedName);
    fs.renameSync(oldPath, newPath);
    return buildFileMeta(savedName, item.originalPath, newPath);
  });
  return { extractedFiles, skippedCount: Number(parsed.skipped || 0) };
}

export async function extractArchiveToDir(archivePath, targetDir) {
  fs.mkdirSync(targetDir, { recursive: true });
  const ext = path.extname(archivePath).toLowerCase();
  if (ext === '.rar') {
    return extractRar(archivePath, targetDir);
  }
  if (ext === '.zip') {
    return extractZip(archivePath, targetDir);
  }
  throw new Error(`Desteklenmeyen arşiv formatı: ${ext}`);
}
