import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './env.mjs';

export function resolveFfmpeg() {
  // Prefer full system ffmpeg (supports eq, colorbalance, vignette, fade, libx264)
  const check = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  if (check.status === 0) return 'ffmpeg';
  const bundled = path.join(
    ROOT,
    'node_modules',
    '@remotion',
    'compositor-win32-x64-msvc',
    'ffmpeg.exe',
  );
  if (fs.existsSync(bundled)) return bundled;
  return null;
}

export function isFfmpegAvailable() {
  return Boolean(resolveFfmpeg());
}

export function getMediaDurationSec(filePath) {
  const ffmpeg = resolveFfmpeg();
  if (!ffmpeg || !fs.existsSync(filePath)) return null;
  const res = spawnSync(ffmpeg, ['-hide_banner', '-i', filePath], {
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  });
  const text = `${res.stdout || ''}\n${res.stderr || ''}`;
  const m = text.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  return Number((h * 3600 + min * 60 + sec).toFixed(3));
}

/**
 * Extracts audio from video/audio and removes silences longer than 0.3s
 * (-35dB, keeping 0.05s padding on each side per AGENTS.md).
 * Also produces a compact 16kHz mono MP3 for fast Colab Whisper transcription.
 */
export function trimSilenceAndPrepareAudio({
  inputPath,
  outputM4aPath,
  outputWhisperMp3Path,
  noiseDb = -35,
  minSilenceSec = 0.3,
  padSec = 0.05,
  onLog = () => {},
}) {
  const ffmpeg = resolveFfmpeg();
  if (!ffmpeg) {
    throw new Error('ffmpeg bulunamadı. Lütfen ffmpeg kurulu olduğundan emin ol.');
  }

  fs.mkdirSync(path.dirname(outputM4aPath), { recursive: true });
  const totalDuration = getMediaDurationSec(inputPath);
  if (!totalDuration || totalDuration <= 0.2) {
    throw new Error('Medya süresi okunamadı veya dosya boş.');
  }

  onLog(`Sessizlik analizi başlatılıyor (> ${minSilenceSec}s, ${noiseDb}dB)...`);
  const detect = spawnSync(
    ffmpeg,
    [
      '-hide_banner',
      '-nostats',
      '-i',
      inputPath,
      '-vn',
      '-af',
      `silencedetect=noise=${noiseDb}dB:d=${minSilenceSec}`,
      '-f',
      'null',
      '-',
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );

  const stderr = detect.stderr || '';
  const silences = [];
  let pendingStart = null;
  for (const line of stderr.split(/\r?\n/)) {
    const sm = line.match(/silence_start:\s*([0-9.]+)/);
    if (sm) {
      pendingStart = Number(sm[1]);
      continue;
    }
    const em = line.match(/silence_end:\s*([0-9.]+)/);
    if (em && pendingStart !== null) {
      silences.push([pendingStart, Number(em[1])]);
      pendingStart = null;
    }
  }
  if (pendingStart !== null) {
    silences.push([pendingStart, totalDuration]);
  }

  const keep = [];
  let cursor = 0;
  for (const [sStart, sEnd] of silences) {
    const cutStart = Math.min(totalDuration, sStart + padSec);
    const cutEnd = Math.max(0, sEnd - padSec);
    if (cutEnd <= cutStart) continue;
    if (cutStart - cursor >= 0.08) {
      keep.push([cursor, cutStart]);
    }
    cursor = Math.max(cursor, cutEnd);
  }
  if (totalDuration - cursor >= 0.08) {
    keep.push([cursor, totalDuration]);
  }

  const finalSegments = keep.length > 0 ? keep : [[0, totalDuration]];
  const estimatedTrimmed = finalSegments.reduce((acc, [a, b]) => acc + (b - a), 0);
  onLog(
    `${silences.length} boşluk algılandı. ${totalDuration.toFixed(1)}s → ~${estimatedTrimmed.toFixed(1)}s`,
  );

  // If too many segments, use ffmpeg silenceremove filter directly to avoid huge filter_complex strings
  let encodeArgs;
  if (finalSegments.length <= 180 && finalSegments.length > 1) {
    const expr = finalSegments
      .map(([a, b]) => `between(t,${a.toFixed(3)},${b.toFixed(3)})`)
      .join('+');
    encodeArgs = [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      inputPath,
      '-vn',
      '-af',
      `aselect='${expr}',asetpts=N/SR/TB`,
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '44100',
      '-ac',
      '2',
      outputM4aPath,
    ];
  } else if (finalSegments.length > 180) {
    encodeArgs = [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      inputPath,
      '-vn',
      '-af',
      `silenceremove=stop_periods=-1:stop_duration=${minSilenceSec}:stop_threshold=${noiseDb}dB:leave_silence=${padSec}`,
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '44100',
      '-ac',
      '2',
      outputM4aPath,
    ];
  } else {
    encodeArgs = [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      inputPath,
      '-vn',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '44100',
      '-ac',
      '2',
      outputM4aPath,
    ];
  }

  const enc = spawnSync(ffmpeg, encodeArgs, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  if (enc.status !== 0) {
    throw new Error(`Ses kırpma hatası: ${enc.stderr || 'ffmpeg failed'}`);
  }

  const actualDuration = getMediaDurationSec(outputM4aPath) || estimatedTrimmed;

  if (outputWhisperMp3Path) {
    const mp3 = spawnSync(
      ffmpeg,
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        outputM4aPath,
        '-ac',
        '1',
        '-ar',
        '16000',
        '-b:a',
        '32k',
        outputWhisperMp3Path,
      ],
      { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
    );
    if (mp3.status !== 0) {
      throw new Error(`Whisper MP3 hazırlama hatası: ${mp3.stderr}`);
    }
  }

  return {
    originalDurationSec: totalDuration,
    trimmedDurationSec: actualDuration,
    silenceCount: silences.length,
    savedSec: Number(Math.max(0, totalDuration - actualDuration).toFixed(2)),
  };
}

export function classifyFile(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (['.mp4', '.mov', '.mkv', '.webm', '.avi'].includes(ext)) return 'video';
  if (['.mp3', '.m4a', '.wav', '.aac', '.ogg', '.flac'].includes(ext)) return 'audio';
  if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) return 'image';
  if (['.txt', '.md', '.json', '.csv', '.srt'].includes(ext)) return 'text';
  return 'other';
}
