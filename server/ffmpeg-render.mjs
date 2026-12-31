import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { PROJECTS_DIR, ROOT } from './env.mjs';
import { resolveFfmpeg } from './media.mjs';

const GRADE_FILTERS = {
  none: null,
  'winter-cozy':
    'eq=contrast=1.08:saturation=1.10:brightness=-0.02,colorbalance=rs=0.04:gs=0.02:bs=0.08:rh=0.10:gh=0.05:bh=-0.06,vignette=PI/5',
  'cinematic-warm':
    'eq=contrast=1.12:saturation=1.08:brightness=-0.03,colorbalance=rs=0.08:gs=0.03:bs=-0.04:rh=0.12:gh=0.04:bh=-0.08,vignette=PI/4.5',
  'teal-orange':
    'eq=contrast=1.16:saturation=1.18,colorbalance=rs=-0.08:gs=0.02:bs=0.10:rh=0.14:gh=0.04:bh=-0.10,vignette=PI/5',
  'moody-dark':
    'eq=contrast=1.20:saturation=0.76:brightness=-0.10,colorbalance=bs=0.08,vignette=PI/3.8',
  'vintage-film':
    'eq=contrast=0.95:saturation=0.82:brightness=0.02,colorbalance=rs=0.09:gs=0.05:bs=-0.06,vignette=PI/4.5',
  'pastel-soft':
    'eq=contrast=0.92:saturation=0.90:brightness=0.06,colorbalance=rs=0.04:bs=0.05',
  'bw-noir':
    'hue=s=0,eq=contrast=1.26:brightness=-0.04,vignette=PI/4',
  vivid:
    'eq=contrast=1.12:saturation=1.34:brightness=0.02',
};

let activeFfmpegChild = null;
let stopFfmpegFlag = false;

export function stopFfmpegRender() {
  stopFfmpegFlag = true;
  if (activeFfmpegChild) {
    try { activeFfmpegChild.kill('SIGTERM'); } catch {}
    activeFfmpegChild = null;
  }
}

function runFfmpeg(ffmpeg, args, { onLog = () => {} } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    activeFfmpegChild = child;
    let errBuf = '';
    child.stderr.on('data', (chunk) => {
      errBuf += chunk.toString('utf8');
      if (errBuf.length > 16000) errBuf = errBuf.slice(-16000);
    });
    child.on('error', (err) => {
      if (activeFfmpegChild === child) activeFfmpegChild = null;
      reject(err);
    });
    child.on('close', (code) => {
      if (activeFfmpegChild === child) activeFfmpegChild = null;
      if (stopFfmpegFlag) {
        reject(new Error('Render kullanıcı tarafından durduruldu.'));
        return;
      }
      if (code === 0) resolve();
      else {
        onLog(errBuf.slice(-400));
        reject(new Error(`FFmpeg hata (${code}): ${errBuf.slice(-260)}`));
      }
    });
  });
}

function targetDimensions(aspectRatio, isPreview) {
  if (aspectRatio === '16:9') {
    return isPreview ? { w: 960, h: 540 } : { w: 1280, h: 720 };
  }
  if (aspectRatio === '1:1') {
    return isPreview ? { w: 640, h: 640 } : { w: 1080, h: 1080 };
  }
  return isPreview ? { w: 540, h: 960 } : { w: 720, h: 1280 };
}

function resolveProjectMediaPath(pDir, relPath) {
  if (!relPath) return null;
  const fname = path.basename(String(relPath));
  const up = path.join(pDir, 'uploads', fname);
  if (fs.existsSync(up)) return up;
  const au = path.join(pDir, 'audio', fname);
  if (fs.existsSync(au)) return au;
  return null;
}

/**
 * Memory-safe sequential FFmpeg MP4 renderer designed to run smoothly
 * inside Render.com Free Tier (512 MB RAM) with zero headless browser overhead.
 */
export async function renderWithFfmpeg({
  projectId,
  storyboard,
  mode = 'preview', // 'preview' | 'full'
  previewSeconds = 8,
  onLog = () => {},
  onProgress = () => {},
}) {
  stopFfmpegFlag = false;
  const ffmpeg = resolveFfmpeg();
  if (!ffmpeg) {
    throw new Error('FFmpeg bulunamadı.');
  }

  const pDir = path.join(PROJECTS_DIR, projectId);
  const rendersDir = path.join(pDir, 'renders');
  const tmpDir = path.join(pDir, `tmp_ff_${Date.now()}`);
  fs.mkdirSync(rendersDir, { recursive: true });
  fs.mkdirSync(tmpDir, { recursive: true });

  const isPreview = mode === 'preview';
  const outputName = isPreview ? 'preview.mp4' : 'final.mp4';
  const finalOut = path.join(rendersDir, outputName);
  const fpsSrc = storyboard.fps || 30;
  const outFps = isPreview ? 24 : 30;
  const preset = isPreview ? 'ultrafast' : 'veryfast';
  const crf = isPreview ? '26' : '22';
  const { w, h } = targetDimensions(storyboard.aspectRatio || '9:16', isPreview);
  const gradePreset = storyboard.colorGrade?.preset || 'none';
  const gradeFilter = GRADE_FILTERS[gradePreset] || null;

  const allClips = Array.isArray(storyboard.clips) ? storyboard.clips : [];
  if (allClips.length === 0) {
    throw new Error('Render edilecek klip bulunamadı.');
  }

  // Cap total duration for fast preview
  const selected = [];
  let accSec = 0;
  for (const c of allClips) {
    const rawDur = Math.max(1, (Number(c.durationInFrames) || 90) / fpsSrc);
    if (isPreview) {
      if (accSec >= previewSeconds) break;
      const take = Math.min(rawDur, previewSeconds - accSec);
      if (take >= 0.5) {
        selected.push({ ...c, renderDurSec: Number(take.toFixed(2)) });
        accSec += take;
      }
    } else {
      selected.push({ ...c, renderDurSec: Number(rawDur.toFixed(2)) });
      accSec += rawDur;
    }
  }

  if (selected.length === 0) {
    throw new Error('Önizleme için yeterli klip süresi yok.');
  }

  const totalSec = Number(accSec.toFixed(2));
  onLog(
    `[cloud-ffmpeg] ${isPreview ? 'Örnek' : 'Tam'} render: ${w}x${h} @ ${outFps}fps, ${selected.length} klip, ${totalSec}s, grade=${gradePreset}`,
  );
  onProgress({ phase: 'rendering', pct: 6, message: `FFmpeg hazırlanıyor (${w}x${h})...` });

  const segPaths = [];
  try {
    for (let i = 0; i < selected.length; i++) {
      if (stopFfmpegFlag) throw new Error('Render durduruldu.');
      const clip = selected[i];
      const dur = clip.renderDurSec;
      const fadeDur = Math.min(0.35, Math.max(0.12, dur / 4));
      const fadeOutStart = Math.max(0.1, dur - fadeDur).toFixed(2);
      const segOut = path.join(tmpDir, `seg_${String(i).padStart(3, '0')}.mp4`);

      const srcPath = resolveProjectMediaPath(pDir, clip.mediaFile);
      const vfParts = [
        `scale=${w}:${h}:force_original_aspect_ratio=increase`,
        `crop=${w}:${h}`,
      ];
      if (gradeFilter) vfParts.push(gradeFilter);
      if (clip.transition !== 'cut') {
        vfParts.push(`fade=t=in:st=0:d=${fadeDur.toFixed(2)}`);
        vfParts.push(`fade=t=out:st=${fadeOutStart}:d=${fadeDur.toFixed(2)}`);
      }
      vfParts.push(`fps=${outFps}`, 'format=yuv420p');
      const vf = vfParts.join(',');

      let args;
      if (clip.mediaType === 'video' && srcPath) {
        const trimStart = Math.max(0, Number(clip.trimStartSec) || 0);
        args = [
          '-y', '-hide_banner', '-loglevel', 'error',
          '-ss', trimStart.toFixed(2),
          '-t', dur.toFixed(2),
          '-i', srcPath,
          '-an',
          '-vf', vf,
          '-c:v', 'libx264', '-preset', preset, '-crf', crf,
          '-threads', '2',
          '-pix_fmt', 'yuv420p',
          segOut,
        ];
      } else if (clip.mediaType === 'image' && srcPath) {
        args = [
          '-y', '-hide_banner', '-loglevel', 'error',
          '-loop', '1',
          '-t', dur.toFixed(2),
          '-i', srcPath,
          '-vf', vf,
          '-c:v', 'libx264', '-preset', preset, '-crf', crf,
          '-threads', '2',
          '-pix_fmt', 'yuv420p',
          segOut,
        ];
      } else {
        args = [
          '-y', '-hide_banner', '-loglevel', 'error',
          '-f', 'lavfi',
          '-i', `color=c=#14110F:s=${w}x${h}:d=${dur.toFixed(2)}:r=${outFps}`,
          '-vf', `fade=t=in:st=0:d=${fadeDur.toFixed(2)},fade=t=out:st=${fadeOutStart}:d=${fadeDur.toFixed(2)},format=yuv420p`,
          '-c:v', 'libx264', '-preset', preset, '-crf', crf,
          '-threads', '2',
          '-pix_fmt', 'yuv420p',
          segOut,
        ];
      }

      onProgress({
        phase: 'rendering',
        pct: Math.round(10 + ((i / selected.length) * 68)),
        message: `Klip ${i + 1}/${selected.length} işleniyor (${clip.mediaType})...`,
      });
      await runFfmpeg(ffmpeg, args, { onLog });
      segPaths.push(segOut);
    }

    // Concat segments losslessly
    onProgress({ phase: 'muxing', pct: 82, message: 'Klipler birleştiriliyor...' });
    const concatList = path.join(tmpDir, 'concat.txt');
    fs.writeFileSync(
      concatList,
      segPaths.map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'),
      'utf8',
    );
    const mergedVideo = path.join(tmpDir, 'merged.mp4');
    await runFfmpeg(
      ffmpeg,
      ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', concatList, '-c', 'copy', mergedVideo],
      { onLog },
    );

    // Prepare background music (uploaded audio OR auto-generated mood track)
    let musicPath = null;
    if (storyboard.musicFile && storyboard.musicFile !== 'project_assets/bgm_auto.m4a') {
      musicPath = resolveProjectMediaPath(pDir, storyboard.musicFile);
    }
    if (!musicPath && storyboard.musicMood && storyboard.musicMood !== 'none') {
      onProgress({ phase: 'muxing', pct: 89, message: `Müzik hazırlanıyor (${storyboard.musicMood})...` });
      const bgmOut = path.join(tmpDir, 'bgm_auto.m4a');
      const py = spawnSync(
        'python',
        [
          path.join(ROOT, 'scripts', 'generate_music.py'),
          '--mood', storyboard.musicMood,
          '--duration', String(Math.max(4, totalSec)),
          '--out', bgmOut,
        ],
        { encoding: 'utf8', timeout: 45000 },
      );
      if (py.status === 0 && fs.existsSync(bgmOut)) {
        musicPath = bgmOut;
      } else {
        const wavAlt = bgmOut.replace(/\.m4a$/i, '.wav');
        if (fs.existsSync(wavAlt)) musicPath = wavAlt;
      }
    }

    onProgress({ phase: 'finalizing', pct: 95, message: 'MP4 tamamlanıyor...' });
    if (fs.existsSync(finalOut)) fs.unlinkSync(finalOut);

    if (musicPath && fs.existsSync(musicPath)) {
      const fadeOutSt = Math.max(0.5, totalSec - 1.5).toFixed(2);
      const vol = Number.isFinite(Number(storyboard.musicVolume)) ? Math.min(0.85, Math.max(0.15, Number(storyboard.musicVolume))) : 0.42;
      await runFfmpeg(
        ffmpeg,
        [
          '-y', '-hide_banner', '-loglevel', 'error',
          '-i', mergedVideo,
          '-i', musicPath,
          '-shortest',
          '-af', `volume=${vol.toFixed(2)},afade=t=in:st=0:d=1.0,afade=t=out:st=${fadeOutSt}:d=1.5`,
          '-c:v', 'copy',
          '-c:a', 'aac', '-b:a', '160k',
          '-movflags', '+faststart',
          finalOut,
        ],
        { onLog },
      );
    } else {
      await runFfmpeg(
        ffmpeg,
        ['-y', '-hide_banner', '-loglevel', 'error', '-i', mergedVideo, '-c', 'copy', '-movflags', '+faststart', finalOut],
        { onLog },
      );
    }

    const sizeMB = Number((fs.statSync(finalOut).size / (1024 * 1024)).toFixed(2));
    onLog(`[cloud-ffmpeg] Tamamlandı -> ${outputName} (${sizeMB} MB)`);
    onProgress({ phase: 'done', pct: 100, message: `Hazır (${sizeMB} MB)` });
    return { outputPath: finalOut, filename: outputName, sizeMB };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
