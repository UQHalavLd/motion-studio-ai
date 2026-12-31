import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { PROJECTS_DIR } from './env.mjs';

const DEFAULT_REPO_URL = 'https://github.com/UQHalavLd/motion-studio-ai.git';

function toCellLines(src) {
  const lines = String(src || '').replace(/\r\n/g, '\n').split('\n');
  return lines.map((l, idx) => (idx < lines.length - 1 ? l + '\n' : l));
}

export function createProjectAssetsZip(projectId, zipOutPath) {
  const pDir = path.join(PROJECTS_DIR, projectId);
  const uploadsDir = path.join(pDir, 'uploads');
  const audioDir = path.join(pDir, 'audio');

  const pyCode = `
import sys, zipfile
from pathlib import Path

uploads = Path(sys.argv[1])
audio = Path(sys.argv[2])
out_zip = Path(sys.argv[3])
out_zip.parent.mkdir(parents=True, exist_ok=True)
if out_zip.exists():
    out_zip.unlink()

allowed = {'.png', '.jpg', '.jpeg', '.webp', '.mp4', '.mov', '.webm', '.mkv', '.mp3', '.m4a', '.wav', '.aac', '.ogg'}
count = 0
with zipfile.ZipFile(out_zip, 'w', compression=zipfile.ZIP_STORED) as zf:
    if uploads.is_dir():
        for f in uploads.rglob('*'):
            if f.is_file() and f.suffix.lower() in allowed:
                zf.write(f, 'project_assets/' + f.name)
                count += 1
    if audio.is_dir():
        trimmed = audio / 'speech_trimmed.m4a'
        if trimmed.is_file():
            zf.write(trimmed, 'project_assets/speech_trimmed.m4a')
            count += 1
print(count)
`;
  const res = spawnSync('python', ['-c', pyCode, uploadsDir, audioDir, zipOutPath], {
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  });
  if (res.status !== 0) {
    throw new Error(`Asset ZIP oluşturulamadı: ${res.stderr || res.stdout}`);
  }
  return Number(res.stdout.trim()) || 0;
}

export function buildColabNotebook({
  project,
  storyboard,
  previewSeconds = 8,
  repoUrl = DEFAULT_REPO_URL,
}) {
  const fps = storyboard.fps || 30;
  const totalFrames = storyboard.durationInFrames || 240;
  const totalSec = (totalFrames / fps).toFixed(1);
  const clipCount = (storyboard.clips || []).length;
  const previewEndFrame = Math.min(
    Math.max(30, totalFrames - 1),
    Math.max(60, Math.round(previewSeconds * fps) - 1),
  );
  const planJsonStr = JSON.stringify(storyboard, null, 2);
  const hasUserMedia = (project.files || []).some((f) => ['image', 'video', 'audio'].includes(f.kind));
  const needsAutoMusic = storyboard.musicFile === 'project_assets/bgm_auto.m4a' && storyboard.musicMood && storyboard.musicMood !== 'none';

  const mdHeader = `# 🎬 Motion Studio — Google Colab Render: ${project.title}

- **Format:** \`${storyboard.aspectRatio}\` · **Süre:** \`${totalSec} sn\` · **Klip:** \`${clipCount}\`
- **Color Grading:** \`${storyboard.colorGrade?.preset || 'none'}\` · **Atmosfer:** \`${storyboard.atmosphere || 'none'}\` · **Müzik:** \`${storyboard.musicMood || 'none'}\`

Sırayla hücreleri çalıştır (**Runtime → Run all**):
1. Kurulum (Node 22 + FFmpeg + Remotion)
2. Kurgu planı (\`edit.json\`), yüklediğin tüm video/fotoğraflar (\`assets.zip\`) ve varsa otomatik kış/ambient müzik üretimi
3. Önce hızlı **örnek video (\`preview.mp4\`)** render & Colab içi oynatma
4. Tam kalite **Full HD \`final.mp4\`** render & otomatik indirme`;

  const cell1Setup = `# @title 1. Kurulum (Node 22 + FFmpeg + Remotion)
import subprocess, shutil
from pathlib import Path

subprocess.run(["bash", "-lc", "nvidia-smi || echo 'CPU modunda devam ediliyor'"])

if shutil.which("node") is None:
    subprocess.run(["bash", "-lc", "curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nodejs"], check=True)

subprocess.run(["bash", "-lc",
    "DEBIAN_FRONTEND=noninteractive apt-get update -qq && "
    "DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "
    "ffmpeg libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 "
    "libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 "
    "libgbm1 libpango-1.0-0 libcairo2 && "
    "(DEBIAN_FRONTEND=noninteractive apt-get install -y -qq libasound2t64 || DEBIAN_FRONTEND=noninteractive apt-get install -y -qq libasound2)"
], check=True)

STUDIO = Path("/content/studio")
if not (STUDIO / ".git").exists():
    subprocess.run(["git", "clone", "--depth", "1", "${repoUrl}", str(STUDIO)], check=True)
else:
    subprocess.run(["git", "-C", str(STUDIO), "pull", "--ff-only"], check=False)

if not (STUDIO / "node_modules" / "remotion").exists():
    subprocess.run(["npm", "install", "--no-audit", "--no-fund"], cwd=str(STUDIO), check=True)

print("\\n✅ Kurulum tamamlandı!")`;

  const cell2Data = `# @title 2. Kurgu Planı, Video/Fotoğraflar (assets.zip) & Otomatik Müzik
import json, subprocess, zipfile
from pathlib import Path

STUDIO = Path("/content/studio")
PROPS_DIR = STUDIO / "props"
ASSETS_DIR = STUDIO / "public"
PROPS_DIR.mkdir(parents=True, exist_ok=True)
(ASSETS_DIR / "project_assets").mkdir(parents=True, exist_ok=True)

EDIT_PLAN = json.loads(r'''${planJsonStr.replace(/'''/g, "\\'\\'\\'")}''')
(PROPS_DIR / "scenes.json").write_text(json.dumps(EDIT_PLAN, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"✅ Kurgu planı yazıldı: {len(EDIT_PLAN['clips'])} klip, {EDIT_PLAN['durationInFrames']} kare")

if ${hasUserMedia ? 'True' : 'False'}:
    from google.colab import files
    print("Lütfen Motion Studio'dan indirdiğin 'assets.zip' dosyasını seç:")
    uploaded = files.upload()
    for name, content in uploaded.items():
        if name.endswith(".zip"):
            tmp = Path("/content") / name
            tmp.write_bytes(content)
            with zipfile.ZipFile(tmp, "r") as zf:
                zf.extractall(ASSETS_DIR)
            print(f"✅ {name} çıkartıldı -> {ASSETS_DIR}")

if ${needsAutoMusic ? 'True' : 'False'}:
    bgm_out = ASSETS_DIR / "project_assets" / "bgm_auto.m4a"
    subprocess.run([
        "python3", str(STUDIO / "scripts" / "generate_music.py"),
        "--mood", "${storyboard.musicMood || 'winter-cozy'}",
        "--duration", "${totalSec}",
        "--out", str(bgm_out),
    ], check=True)
    print(f"🎵 Otomatik müzik hazır: {bgm_out}")`;

  const cell3Preview = `# @title 3. Hızlı Örnek Render (preview.mp4) & Colab İçi Önizleme
import subprocess, base64
from pathlib import Path
from IPython.display import HTML, display

STUDIO = Path("/content/studio")
OUT = Path("/content/preview.mp4")
if OUT.exists():
    OUT.unlink()

cmd = [
    "npx", "remotion", "render", "src/index.ts", "StudioComposition", str(OUT),
    "--props=props/scenes.json",
    "--frames=0-${previewEndFrame}",
    "--scale=0.6",
    "--concurrency=2",
    "--log=info",
]
print("$", " ".join(cmd))
subprocess.run(cmd, cwd=str(STUDIO), check=True)
print(f"\\n✅ Örnek render hazır: {OUT} ({OUT.stat().st_size / (1024*1024):.2f} MB)")

b64 = base64.b64encode(OUT.read_bytes()).decode("ascii")
display(HTML(f'<video controls width="520" src="data:video/mp4;base64,{b64}"></video>'))`;

  const cell4Final = `# @title 4. Tam Video Full HD Render (final.mp4) & Otomatik İndir
import subprocess
from pathlib import Path
from google.colab import files

STUDIO = Path("/content/studio")
OUT = Path("/content/final.mp4")
if OUT.exists():
    OUT.unlink()

cmd = [
    "npx", "remotion", "render", "src/index.ts", "StudioComposition", str(OUT),
    "--props=props/scenes.json",
    "--concurrency=2",
    "--log=info",
]
print("$", " ".join(cmd))
subprocess.run(cmd, cwd=str(STUDIO), check=True)
print(f"\\n🎉 Full HD video hazır: {OUT} ({OUT.stat().st_size / (1024*1024):.2f} MB)")
files.download(str(OUT))`;

  return {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {
      colab: { name: `${project.title} — Motion Studio`, provenance: [], gpuType: 'T4' },
      kernelspec: { name: 'python3', display_name: 'Python 3' },
      accelerator: 'GPU',
    },
    cells: [
      { cell_type: 'markdown', metadata: {}, source: toCellLines(mdHeader) },
      { cell_type: 'code', execution_count: null, metadata: {}, outputs: [], source: toCellLines(cell1Setup) },
      { cell_type: 'code', execution_count: null, metadata: {}, outputs: [], source: toCellLines(cell2Data) },
      { cell_type: 'code', execution_count: null, metadata: {}, outputs: [], source: toCellLines(cell3Preview) },
      { cell_type: 'code', execution_count: null, metadata: {}, outputs: [], source: toCellLines(cell4Final) },
    ],
  };
}
