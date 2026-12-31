import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { getEvrenApiKeys, getEvrenBaseUrl, getGeminiApiKey } from './env.mjs';
import { getMediaDurationSec, resolveFfmpeg } from './media.mjs';

const GEMINI_VISION_MODELS = [
  'gemini-3-flash-preview',
  'gemini-flash-lite-latest',
];

const EVREN_MODELS = [
  'qwen3.8-flash-next',
  'deepseek-v4.1-flash',
  'auto',
  'gemma-4-26b-moe',
];

const VALID_TEMPLATES = new Set([
  'editorial-16x9',
  'shorts-9x16',
  'data-table-16x9',
  'diagram-flow-16x9',
  'kinetic-hook-16x9',
]);

export function extractYoutubeId(url) {
  const s = String(url || '').trim();
  if (!s) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) return m[1];
  }
  return null;
}

function extractJsonText(raw) {
  const trimmed = String(raw || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}

async function fetchYoutubeOembed(url) {
  try {
    const api = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`;
    const res = await fetch(api, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      title: String(data.title || '').trim(),
      author: String(data.author_name || '').trim(),
    };
  } catch {
    return null;
  }
}

async function downloadYoutubeThumbnails(videoId, refDir) {
  const candidates = [
    `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`,
    `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
    `https://img.youtube.com/vi/${videoId}/1.jpg`,
    `https://img.youtube.com/vi/${videoId}/2.jpg`,
    `https://img.youtube.com/vi/${videoId}/3.jpg`,
  ];
  const frames = [];
  for (let i = 0; i < candidates.length; i++) {
    try {
      const res = await fetch(candidates[i], { signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 2500) continue;
      const fname = `frame_${String(frames.length + 1).padStart(2, '0')}.jpg`;
      fs.writeFileSync(path.join(refDir, fname), buf);
      frames.push(fname);
    } catch {}
  }
  return frames;
}

function extractKeyframes(videoPath, refDir, durationSec) {
  const ffmpeg = resolveFfmpeg();
  if (!ffmpeg || !fs.existsSync(videoPath)) return [];
  const dur = Math.max(2, Number(durationSec) || getMediaDurationSec(videoPath) || 18);
  const count = 6;
  const frames = [];

  for (let i = 0; i < count; i++) {
    const ratio = 0.08 + (i / (count - 1)) * 0.82;
    const ts = Math.max(0.1, Math.min(dur - 0.1, dur * ratio));
    const fname = `frame_${String(i + 1).padStart(2, '0')}.jpg`;
    const outPath = path.join(refDir, fname);
    const res = spawnSync(
      ffmpeg,
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-ss',
        ts.toFixed(2),
        '-i',
        videoPath,
        '-frames:v',
        '1',
        '-vf',
        'scale=640:-2',
        '-q:v',
        '4',
        outPath,
      ],
      { encoding: 'utf8', timeout: 20000 },
    );
    if (res.status === 0 && fs.existsSync(outPath) && fs.statSync(outPath).size > 1000) {
      frames.push(fname);
    }
  }
  return frames;
}

function sanitizeBlueprint(raw, { sourceLabel, durationSec, isVerticalGuess }) {
  const recommendedTemplateId = VALID_TEMPLATES.has(raw?.recommendedTemplateId)
    ? raw.recommendedTemplateId
    : isVerticalGuess
      ? 'shorts-9x16'
      : 'editorial-16x9';

  const pacingRaw = Number(raw?.pacingSec);
  const pacingSec = Number.isFinite(pacingRaw)
    ? Math.max(2, Math.min(8, Number(pacingRaw.toFixed(1))))
    : 3.5;

  const outline = Array.isArray(raw?.structureOutline)
    ? raw.structureOutline.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 8)
    : ['0-4s: Güçlü açılış kancası', '4-10s: Ana fikir kartları', '10-16s: Süreç veya karşılaştırma', '16-20s: Kapanış çağrısı'];

  return {
    summary: String(raw?.summary || `${sourceLabel} videosunun ritim ve sahne düzenine benzer bir motion graphics akışı hazırlandı.`).slice(0, 500),
    pacingSec,
    recommendedTemplateId,
    hookStyle: String(raw?.hookStyle || 'Merak uyandıran hızlı serif kanca başlık').slice(0, 220),
    visualStyle: String(raw?.visualStyle || 'Temiz kart geçişleri, vurgu kelimeler ve dengeli tipografi').slice(0, 260),
    colorMood: ['espresso', 'cream', 'lilac'].includes(raw?.colorMood) ? raw.colorMood : 'espresso',
    structureOutline: outline,
    promptDirectives: String(
      raw?.promptDirectives ||
        'Açılışta dikkat çekici tek cümlelik kanca kullan, her 3-4 saniyede sahne kompozisyonunu değiştir ve kapanışta net bir özet veya çağrı yap.',
    ).slice(0, 600),
    durationSec: durationSec ? Number(durationSec.toFixed(1)) : null,
  };
}

export async function analyzeReferenceVideo({
  projectDir,
  youtubeUrl = '',
  localVideoPath = '',
  onLog = () => {},
}) {
  const refDir = path.join(projectDir, 'reference');
  fs.rmSync(refDir, { recursive: true, force: true });
  fs.mkdirSync(refDir, { recursive: true });

  let sourceType = localVideoPath ? 'local' : 'youtube';
  let sourceLabel = '';
  let sourceAuthor = '';
  let durationSec = null;
  let videoPath = localVideoPath || '';
  let frames = [];
  let isVerticalGuess = false;

  if (sourceType === 'youtube') {
    const videoId = extractYoutubeId(youtubeUrl);
    if (!videoId) {
      throw new Error('Geçerli bir YouTube linki gir (youtube.com/watch?v=..., youtu.be/... veya shorts/...).');
    }
    isVerticalGuess = youtubeUrl.includes('/shorts/');
    onLog(`YouTube referans analiz ediliyor: ${videoId}`);

    const oembed = await fetchYoutubeOembed(youtubeUrl);
    sourceLabel = oembed?.title || `YouTube (${videoId})`;
    sourceAuthor = oembed?.author || '';

    onLog('yt-dlp ile düşük çözünürlüklü önizleme indiriliyor...');
    const outTpl = path.join(refDir, 'ref.%(ext)s');
    const dl = spawnSync(
      'python',
      [
        '-m',
        'yt_dlp',
        '-f',
        'worst[ext=mp4]/best[height<=360][ext=mp4]/best[height<=480]',
        '--no-playlist',
        '--no-warnings',
        '--max-filesize',
        '45M',
        '-o',
        outTpl,
        youtubeUrl,
      ],
      { encoding: 'utf8', timeout: 60000 },
    );

    if (dl.status === 0) {
      const files = fs.readdirSync(refDir).filter((f) => f.startsWith('ref.') && !f.endsWith('.part'));
      if (files.length > 0) {
        videoPath = path.join(refDir, files[0]);
        durationSec = getMediaDurationSec(videoPath);
        frames = extractKeyframes(videoPath, refDir, durationSec);
        onLog(`Video indirildi (${durationSec ? durationSec.toFixed(1) + 's' : '?'}), ${frames.length} kare çıkarıldı.`);
      }
    }

    if (frames.length === 0) {
      onLog('Video doğrudan indirilemedi; YouTube kapak/sahne önizleme kareleri alınıyor...');
      frames = await downloadYoutubeThumbnails(videoId, refDir);
      onLog(`${frames.length} önizleme karesi alındı.`);
    }
  } else {
    if (!fs.existsSync(localVideoPath)) {
      throw new Error('Yüklenen referans video dosyası bulunamadı.');
    }
    const targetCopy = path.join(refDir, `ref${path.extname(localVideoPath).toLowerCase() || '.mp4'}`);
    if (path.resolve(localVideoPath) !== path.resolve(targetCopy)) {
      fs.copyFileSync(localVideoPath, targetCopy);
    }
    videoPath = targetCopy;
    sourceLabel = path.basename(localVideoPath);
    durationSec = getMediaDurationSec(videoPath);
    frames = extractKeyframes(videoPath, refDir, durationSec);
    onLog(`Yerel referans video hazır (${durationSec ? durationSec.toFixed(1) + 's' : '?'}), ${frames.length} kare çıkarıldı.`);
  }

  const promptText = `Sen kıdemli bir video kurgu ve motion graphics yönetmenisin.
Bu örnek/referans videoyu analiz et ve ona BENZER bir motion graphics video üretebilmemiz için JSON stil şablonu çıkar.

Kaynak Başlık: ${sourceLabel}
Kanal/Yazar: ${sourceAuthor || 'Bilinmiyor'}
Süre: ${durationSec ? `${durationSec.toFixed(1)} saniye` : 'Bilinmiyor'}
Kare sayısı: ${frames.length}

SADECE GEÇERLİ JSON DÖNDÜR:
{
  "summary": "Videonun kurgu ve anlatım tarzını özetleyen 2-3 Türkçe cümle",
  "pacingSec": 3.5,
  "recommendedTemplateId": "editorial-16x9 | shorts-9x16 | data-table-16x9 | diagram-flow-16x9 | kinetic-hook-16x9",
  "hookStyle": "İlk 3-5 saniyedeki kanca tekniği",
  "visualStyle": "Tipografi, kart, diyagram, tablo ve geçiş yoğunluğu",
  "colorMood": "espresso | cream | lilac",
  "structureOutline": ["0-4s: ...", "4-8s: ...", "8-14s: ...", "14-20s: ..."],
  "promptDirectives": "AI storyboard motoruna aktarılacak somut kurgu kuralları"
}`;

  let parsed = null;
  let analyzedBy = 'fallback';
  const geminiKey = getGeminiApiKey();

  // Try Gemini Vision with extracted frames
  if (geminiKey) {
    const parts = [{ text: promptText }];
    for (const f of frames.slice(0, 6)) {
      const fp = path.join(refDir, f);
      if (fs.existsSync(fp)) {
        parts.push({
          inlineData: {
            mimeType: 'image/jpeg',
            data: fs.readFileSync(fp).toString('base64'),
          },
        });
      }
    }

    for (const model of GEMINI_VISION_MODELS) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(30000),
          body: JSON.stringify({
            contents: [{ role: 'user', parts }],
            generationConfig: {
              temperature: 0.4,
              responseMimeType: 'application/json',
            },
          }),
        });
        if (!res.ok) continue;
        const data = await res.json();
        const txt = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
        if (!txt) continue;
        parsed = JSON.parse(extractJsonText(txt));
        analyzedBy = `gemini/${model}`;
        break;
      } catch {}
    }
  }

  // Fallback to Evren LLM text-only analysis if Gemini unavailable
  if (!parsed) {
    const evrenKeys = getEvrenApiKeys();
    const baseUrl = getEvrenBaseUrl();
    for (const ek of evrenKeys) {
      for (const model of EVREN_MODELS) {
        try {
          const res = await fetch(`${baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${ek}`,
            },
            signal: AbortSignal.timeout(25000),
            body: JSON.stringify({
              model,
              temperature: 0.4,
              messages: [{ role: 'user', content: promptText }],
            }),
          });
          if (!res.ok) {
            if (res.status === 401 || res.status === 403) break;
            continue;
          }
          const data = await res.json();
          const txt = data?.choices?.[0]?.message?.content || '';
          if (!txt) continue;
          parsed = JSON.parse(extractJsonText(txt));
          analyzedBy = `evren/${model}`;
          break;
        } catch {}
      }
      if (parsed) break;
    }
  }

  const blueprint = sanitizeBlueprint(parsed || {}, {
    sourceLabel,
    durationSec,
    isVerticalGuess,
  });

  // Remove the heavy temporary video file after keyframes are extracted (keeps disk lean)
  if (videoPath && fs.existsSync(videoPath)) {
    try { fs.unlinkSync(videoPath); } catch {}
  }

  const result = {
    ...blueprint,
    sourceType,
    sourceUrl: sourceType === 'youtube' ? youtubeUrl : null,
    sourceLabel,
    sourceAuthor,
    analyzedBy,
    frames,
    analyzedAt: new Date().toISOString(),
  };

  fs.writeFileSync(path.join(refDir, 'reference.json'), JSON.stringify(result, null, 2), 'utf8');
  return result;
}
