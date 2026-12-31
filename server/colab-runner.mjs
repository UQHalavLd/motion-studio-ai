import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { PROJECTS_DIR, ROOT, getColabAdcPath } from './env.mjs';

const COLAB_SESSION = 'studio-vm';
let activeChild = null;
let stopRequested = false;

function colabBaseArgs() {
  const adcPath = getColabAdcPath();
  if (adcPath) return ['--auth=adc'];
  return [];
}

function colabEnv() {
  const adcPath = getColabAdcPath();
  if (adcPath) return { ...process.env, GOOGLE_APPLICATION_CREDENTIALS: adcPath };
  return process.env;
}

export function getColabAuthStatus() {
  const res = spawnSync('colab', [...colabBaseArgs(), 'whoami'], {
    encoding: 'utf8',
    timeout: 12000,
    env: colabEnv(),
    shell: false,
  });
  const text = `${res.stdout || ''}\n${res.stderr || ''}`;
  if (res.status === 0 && text.includes('Email:')) {
    const emailMatch = text.match(/Email:\s*(\S+)/);
    const expiresMatch = text.match(/Expires in:\s*(.+)/);
    return {
      authenticated: true,
      mode: getColabAdcPath() ? 'adc' : 'oauth2',
      email: emailMatch ? emailMatch[1] : null,
      expiresIn: expiresMatch ? expiresMatch[1].trim() : null,
    };
  }
  return {
    authenticated: false,
    email: null,
    error:
      text.trim().slice(0, 200) ||
      'Bulut sunucuda Colab CLI oturumu yok — "Colab Render Notebook İndir (.ipynb)" ile anında Colab’da render alabilirsin.',
  };
}

export function stopActiveJob({ onLog = () => {} } = {}) {
  stopRequested = true;
  if (activeChild) {
    try {
      activeChild.kill('SIGTERM');
    } catch {}
    activeChild = null;
  }
  onLog('Colab oturumu kapatılıyor...');
  try {
    spawnSync('colab', [...colabBaseArgs(), 'stop', '-s', COLAB_SESSION], {
      encoding: 'utf8',
      timeout: 15000,
      env: colabEnv(),
    });
  } catch {}
}

function runProcess(cmd, args, { cwd = ROOT, env = process.env, onLine = () => {} } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      env,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    activeChild = child;

    let fullOutput = '';
    const handleChunk = (buf) => {
      const str = buf.toString('utf8');
      fullOutput += str;
      for (const line of str.split(/\r?\n/)) {
        const t = line.trim();
        if (t) onLine(t);
      }
    };

    child.stdout.on('data', handleChunk);
    child.stderr.on('data', handleChunk);

    child.on('error', (err) => {
      if (activeChild === child) activeChild = null;
      reject(err);
    });

    child.on('close', (code) => {
      if (activeChild === child) activeChild = null;
      if (stopRequested) {
        reject(new Error('İşlem kullanıcı tarafından durduruldu.'));
        return;
      }
      if (code === 0) resolve(fullOutput);
      else reject(new Error(`${cmd} ${args.join(' ')} çıkış kodu ${code}: ${fullOutput.slice(-400)}`));
    });
  });
}

async function ensureColabSession({ gpu = 'T4', onLog = () => {} } = {}) {
  const auth = getColabAuthStatus();
  if (!auth.authenticated) {
    throw new Error(
      'Colab CLI oturumu aktif değil. Bunun yerine yukarıdaki "Colab Notebook İndir (.ipynb)" butonuyla Google Colab’da tek tıkla render alabilirsin.',
    );
  }
  const base = colabBaseArgs();
  const env = colabEnv();
  const sessionsRes = spawnSync('colab', [...base, 'sessions'], {
    encoding: 'utf8',
    timeout: 15000,
    env,
  });
  const sessionsOut = `${sessionsRes.stdout || ''}\n${sessionsRes.stderr || ''}`;
  if (sessionsOut.includes(COLAB_SESSION)) {
    onLog(`Mevcut Colab oturumu kullanılıyor: ${COLAB_SESSION}`);
    return;
  }

  if (gpu === 'T4') {
    onLog('Google Colab T4 GPU oturumu açılıyor...');
    try {
      await runProcess('colab', [...base, 'new', '-s', COLAB_SESSION, '--gpu', 'T4'], {
        env,
        onLine: onLog,
      });
      return;
    } catch (err) {
      if (stopRequested) throw err;
      onLog(`T4 GPU alınamadı (${err.message.slice(0, 120)}). CPU oturumuna geçiliyor...`);
    }
  }

  onLog('Google Colab CPU oturumu açılıyor...');
  await runProcess('colab', [...base, 'new', '-s', COLAB_SESSION], { env, onLine: onLog });
}

export async function stopColabSession({ onLog = () => {} } = {}) {
  onLog(`Colab oturumu kapatılıyor (${COLAB_SESSION})...`);
  try {
    await runProcess('colab', [...colabBaseArgs(), 'stop', '-s', COLAB_SESSION], {
      env: colabEnv(),
      onLine: onLog,
    });
  } catch (err) {
    onLog(`Oturum kapatma uyarısı: ${err.message.slice(0, 120)}`);
  }
}

function createStudioBundleZip({ projectId, propsFilePath, uploadsDir, zipOutPath }) {
  const pyCode = `
import os, sys, zipfile
from pathlib import Path

root = Path(sys.argv[1])
zip_out = Path(sys.argv[2])
props_file = Path(sys.argv[3])
uploads_dir = Path(sys.argv[4])

zip_out.parent.mkdir(parents=True, exist_ok=True)
if zip_out.exists():
    zip_out.unlink()

include_files = ['package.json', 'package-lock.json', 'tsconfig.json', 'remotion.config.ts']
include_dirs = ['src', 'scripts', os.path.join('public', 'sfx')]

with zipfile.ZipFile(zip_out, 'w', compression=zipfile.ZIP_STORED) as zf:
    for rel in include_files:
        p = root / rel
        if p.is_file():
            zf.write(p, rel.replace('\\\\', '/'))
    for d in include_dirs:
        base = root / d
        if not base.is_dir():
            continue
        for f in base.rglob('*'):
            if f.is_file():
                zf.write(f, f.relative_to(root).as_posix())
    if props_file.is_file():
        zf.write(props_file, 'props/scenes.json')
    if uploads_dir.is_dir():
        for f in uploads_dir.rglob('*'):
            if f.is_file() and f.suffix.lower() in ('.png', '.jpg', '.jpeg', '.webp', '.mp4', '.mov', '.webm', '.mkv', '.mp3', '.m4a', '.wav', '.aac', '.ogg'):
                zf.write(f, 'public/project_assets/' + f.name)

print(zip_out.stat().st_size)
`;
  const res = spawnSync(
    'python',
    ['-c', pyCode, ROOT, zipOutPath, propsFilePath, uploadsDir],
    { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 },
  );
  if (res.status !== 0) {
    throw new Error(`Bundle zip oluşturulamadı: ${res.stderr || res.stdout}`);
  }
  return Number(res.stdout.trim()) || 0;
}

export async function transcribeOnColab({
  projectId,
  mp3Path,
  gpu = 'T4',
  keepVmAlive = false,
  onLog = () => {},
}) {
  stopRequested = false;
  const pDir = path.join(PROJECTS_DIR, projectId);
  const outJson = path.join(pDir, 'transcript.json');
  const outTxt = path.join(pDir, 'transcript.txt');

  await ensureColabSession({ gpu, onLog });

  try {
    const base = colabBaseArgs();
    const env = colabEnv();
    onLog('Ses dosyası Colab VM üzerine yükleniyor...');
    await runProcess('colab', [...base, 'upload', '-s', COLAB_SESSION, mp3Path, '/content/speech_for_whisper.mp3'], {
      env,
      onLine: onLog,
    });

    onLog('Colab Whisper (faster-whisper large-v3-turbo) çalışıyor...');
    const scriptPath = path.join(ROOT, 'scripts', 'colab_transcribe.py');
    await runProcess(
      'colab',
      [
        ...base,
        'exec',
        '-s',
        COLAB_SESSION,
        '--env',
        'AUDIO_PATH=/content/speech_for_whisper.mp3',
        '-f',
        scriptPath,
      ],
      { env, onLine: onLog },
    );

    onLog('Transkript dosyaları indiriliyor...');
    await runProcess('colab', [...base, 'download', '-s', COLAB_SESSION, '/content/transcript.json', outJson], {
      env,
      onLine: onLog,
    });
    await runProcess('colab', [...base, 'download', '-s', COLAB_SESSION, '/content/transcript.txt', outTxt], {
      env,
      onLine: onLog,
    });

    return {
      jsonPath: outJson,
      txtPath: outTxt,
      text: fs.existsSync(outTxt) ? fs.readFileSync(outTxt, 'utf8') : '',
    };
  } finally {
    if (!keepVmAlive && !stopRequested) {
      await stopColabSession({ onLog });
    }
  }
}

export async function renderOnColab({
  projectId,
  storyboard,
  mode = 'preview', // 'preview' | 'full'
  previewSeconds = 8,
  gpu = 'T4',
  keepVmAlive = false,
  onLog = () => {},
  onProgress = () => {},
}) {
  stopRequested = false;
  const pDir = path.join(PROJECTS_DIR, projectId);
  const propsPath = path.join(pDir, 'scenes.json');
  const uploadsDir = path.join(pDir, 'uploads');
  const rendersDir = path.join(pDir, 'renders');
  const zipPath = path.join(pDir, 'studio_bundle.zip');
  fs.mkdirSync(rendersDir, { recursive: true });
  fs.writeFileSync(propsPath, JSON.stringify(storyboard, null, 2), 'utf8');

  const isPreview = mode === 'preview';
  const outputName = isPreview ? 'preview.mp4' : 'final.mp4';
  const localOut = path.join(rendersDir, outputName);
  const fps = storyboard.fps || 30;
  const previewEndFrame = Math.min(
    Math.max(30, storyboard.durationInFrames - 1),
    Math.max(60, Math.round(previewSeconds * fps) - 1),
  );
  const previewFramesArg = isPreview ? `0-${previewEndFrame}` : '';
  const scaleArg = isPreview ? '0.667' : '1';

  onProgress({ phase: 'bundling', pct: 8, message: 'Proje paketi hazırlanıyor...' });
  const zipBytes = createStudioBundleZip({
    projectId,
    propsFilePath: propsPath,
    uploadsDir,
    zipOutPath: zipPath,
  });
  onLog(`Paket hazır: ${(zipBytes / (1024 * 1024)).toFixed(2)} MB`);

  onProgress({ phase: 'provisioning', pct: 16, message: 'Google Colab oturumu açılıyor...' });
  await ensureColabSession({ gpu, onLog });

  try {
    const base = colabBaseArgs();
    const env = colabEnv();
    onProgress({ phase: 'uploading', pct: 26, message: 'Paket Colab VM’e yükleniyor...' });
    await runProcess(
      'colab',
      [...base, 'upload', '-s', COLAB_SESSION, zipPath, '/content/studio_bundle.zip'],
      { env, onLine: onLog },
    );

    let audioEnv = '';
    if (storyboard.audioFile) {
      const localAudio = path.join(pDir, storyboard.audioFile.replace(/^project_assets\//, ''));
      const altAudio = path.join(pDir, 'audio', path.basename(storyboard.audioFile));
      const audioSrc = fs.existsSync(localAudio)
        ? localAudio
        : fs.existsSync(altAudio)
          ? altAudio
          : null;
      if (audioSrc) {
        const remoteName = path.basename(audioSrc);
        onLog(`Ses dosyası yükleniyor: ${remoteName}`);
        await runProcess(
          'colab',
          [...base, 'upload', '-s', COLAB_SESSION, audioSrc, `/content/${remoteName}`],
          { env, onLine: onLog },
        );
        audioEnv = storyboard.audioFile;
      }
    }

    onProgress({
      phase: 'rendering',
      pct: 35,
      message: isPreview
        ? `Colab örnek render alıyor (${previewSeconds} sn)...`
        : 'Colab tam Full HD render alıyor...',
    });

    const scriptPath = path.join(ROOT, 'scripts', 'colab_render_studio.py');
    const execArgs = [
      ...base,
      'exec',
      '-s',
      COLAB_SESSION,
      '--env',
      'PROPS_PATH=props/scenes.json',
      '--env',
      `OUTPUT_NAME=${outputName}`,
      '--env',
      `SCALE=${scaleArg}`,
    ];
    if (audioEnv) execArgs.push('--env', `AUDIO_FILE=${audioEnv}`);
    if (previewFramesArg) execArgs.push('--env', `PREVIEW_FRAMES=${previewFramesArg}`);
    execArgs.push('-f', scriptPath);

    const totalTargetFrames = isPreview
      ? previewEndFrame + 1
      : storyboard.durationInFrames;

    await runProcess('colab', execArgs, {
      env,
      onLine: (line) => {
        onLog(line);
        const m = line.match(/Rendered\s+(\d+)\/(\d+)/i);
        if (m) {
          const done = Number(m[1]);
          const tot = Number(m[2]) || totalTargetFrames;
          const pct = Math.min(89, 35 + Math.round((done / Math.max(1, tot)) * 54));
          onProgress({
            phase: 'rendering',
            pct,
            message: `Colab render: ${done}/${tot} kare`,
          });
        }
      },
    });

    onProgress({ phase: 'downloading', pct: 92, message: 'Video indiriliyor...' });
    if (fs.existsSync(localOut)) fs.unlinkSync(localOut);
    await runProcess(
      'colab',
      [...base, 'download', '-s', COLAB_SESSION, `/content/${outputName}`, localOut],
      { env, onLine: onLog },
    );

    const sizeMB = Number((fs.statSync(localOut).size / (1024 * 1024)).toFixed(2));
    onLog(`Render tamamlandı: ${outputName} (${sizeMB} MB)`);
    onProgress({ phase: 'done', pct: 100, message: `Tamamlandı (${sizeMB} MB)` });
    return { outputPath: localOut, filename: outputName, sizeMB };
  } finally {
    if (!keepVmAlive && !stopRequested) {
      await stopColabSession({ onLog });
    }
  }
}

export async function renderLocal({
  projectId,
  storyboard,
  mode = 'preview',
  previewSeconds = 8,
  onLog = () => {},
  onProgress = () => {},
}) {
  stopRequested = false;
  const pDir = path.join(PROJECTS_DIR, projectId);
  const propsPath = path.join(pDir, 'scenes.json');
  const uploadsDir = path.join(pDir, 'uploads');
  const rendersDir = path.join(pDir, 'renders');
  const localAssetsDir = path.join(ROOT, 'public', 'project_assets');
  fs.mkdirSync(rendersDir, { recursive: true });
  fs.mkdirSync(localAssetsDir, { recursive: true });

  // Clean and stage project assets into public/project_assets/ for local Remotion render
  for (const f of fs.readdirSync(localAssetsDir)) {
    try { fs.unlinkSync(path.join(localAssetsDir, f)); } catch {}
  }
  if (fs.existsSync(uploadsDir)) {
    for (const f of fs.readdirSync(uploadsDir)) {
      const src = path.join(uploadsDir, f);
      if (fs.statSync(src).isFile() && /\.(png|jpe?g|webp|mp4|mov|webm|mkv|mp3|m4a|wav|aac|ogg)$/i.test(f)) {
        fs.copyFileSync(src, path.join(localAssetsDir, f));
      }
    }
  }
  if (storyboard.musicFile === 'project_assets/bgm_auto.m4a' && storyboard.musicMood && storyboard.musicMood !== 'none') {
    const bgmOut = path.join(localAssetsDir, 'bgm_auto.m4a');
    const durSec = Math.max(5, Math.round(storyboard.durationInFrames / (storyboard.fps || 30)));
    spawnSync('python', [path.join(ROOT, 'scripts', 'generate_music.py'), '--mood', storyboard.musicMood, '--duration', String(durSec), '--out', bgmOut], { encoding: 'utf8' });
  }
  if (storyboard.audioFile) {
    const audioName = path.basename(storyboard.audioFile);
    const srcAudio = path.join(pDir, 'audio', audioName);
    if (fs.existsSync(srcAudio)) {
      fs.copyFileSync(srcAudio, path.join(localAssetsDir, audioName));
    }
  }

  fs.writeFileSync(propsPath, JSON.stringify(storyboard, null, 2), 'utf8');

  const isPreview = mode === 'preview';
  const outputName = isPreview ? 'preview.mp4' : 'final.mp4';
  const localOut = path.join(rendersDir, outputName);
  const fps = storyboard.fps || 30;
  const previewEndFrame = Math.min(
    Math.max(30, storyboard.durationInFrames - 1),
    Math.max(60, Math.round(previewSeconds * fps) - 1),
  );

  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const args = [
    'remotion',
    'render',
    'src/index.ts',
    'StudioComposition',
    localOut,
    `--props=${propsPath}`,
    '--concurrency=2',
    '--log=info',
  ];
  if (isPreview) {
    args.push(`--frames=0-${previewEndFrame}`, '--scale=0.667');
  }

  onProgress({ phase: 'rendering', pct: 20, message: 'Yerel render başlatılıyor...' });
  onLog(`$ ${npxCmd} ${args.join(' ')}`);

  await runProcess(npxCmd, args, {
    cwd: ROOT,
    onLine: (line) => {
      onLog(line);
      const m = line.match(/Rendered\s+(\d+)\/(\d+)/i);
      if (m) {
        const done = Number(m[1]);
        const tot = Number(m[2]) || 1;
        const pct = Math.min(96, 20 + Math.round((done / tot) * 76));
        onProgress({ phase: 'rendering', pct, message: `Yerel render: ${done}/${tot} kare` });
      }
    },
  });

  const sizeMB = Number((fs.statSync(localOut).size / (1024 * 1024)).toFixed(2));
  onLog(`Yerel render tamamlandı: ${outputName} (${sizeMB} MB)`);
  onProgress({ phase: 'done', pct: 100, message: `Tamamlandı (${sizeMB} MB)` });
  return { outputPath: localOut, filename: outputName, sizeMB };
}
