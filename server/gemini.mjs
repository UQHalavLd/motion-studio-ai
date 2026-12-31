import { getEvrenApiKeys, getEvrenBaseUrl, getGeminiApiKey } from './env.mjs';
import { getTemplateById } from './templates.mjs';

const VALID_GRADES = new Set([
  'none',
  'winter-cozy',
  'cinematic-warm',
  'teal-orange',
  'moody-dark',
  'vintage-film',
  'pastel-soft',
  'bw-noir',
  'vivid',
]);
const VALID_ATMO = new Set(['none', 'snow', 'bokeh', 'film-dust']);
const VALID_MOODS = new Set(['none', 'winter-cozy', 'lofi-chill', 'cinematic-ambient', 'upbeat-minimal']);
const VALID_MOTIONS = new Set(['zoomIn', 'zoomOut', 'panLeft', 'panRight', 'static']);
const VALID_TRANS = new Set(['crossfade', 'dipBlack', 'zoomCut', 'slideLeft', 'cut']);
const VALID_POS = new Set(['none', 'bottom', 'center', 'top']);
const VALID_STYLES = new Set(['minimal-sans', 'editorial-serif', 'cinematic-caps', 'subtitle-bar']);

const GEMINI_MODELS = ['gemini-3-flash-preview', 'gemini-flash-lite-latest', 'gemini-flash-latest'];
const EVREN_MODELS = ['qwen3.8-flash-next', 'deepseek-v4.1-flash', 'auto', 'gemma-4-26b-moe'];

function extractJsonText(raw) {
  const trimmed = String(raw || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}

function inferFromPrompt(prompt, template) {
  const p = String(prompt || '').toLocaleLowerCase('tr-TR');
  const isWinter = /kış|kis|noel|christmas|kar|snow|yılbaşı|yilbasi|soğuk|sıcak/.test(p);
  const isSade = /sade|minimal|süslü değil|suslu degil|yazısız|temiz|abartısız/.test(p);
  const isDark = /karanlık|karanlik|moody|noir|gece/.test(p);
  const isVintage = /vintage|retro|nostalji|film|eski/.test(p);
  const isBW = /siyah beyaz|monokrom|black and white/.test(p);
  const isWarm = /sıcak|sicak|altın|golden|gün batımı|warm/.test(p);

  const grade = isBW
    ? 'bw-noir'
    : isWinter
      ? 'winter-cozy'
      : isDark
        ? 'moody-dark'
        : isVintage
          ? 'vintage-film'
          : isWarm
            ? 'cinematic-warm'
            : template.defaultGrade || 'winter-cozy';

  const atmosphere = isWinter
    ? 'snow'
    : isVintage
      ? 'film-dust'
      : template.defaultAtmosphere || 'none';

  const musicMood = isWinter
    ? 'winter-cozy'
    : isSade
      ? 'lofi-chill'
      : template.defaultMusicMood || 'lofi-chill';

  return { grade, atmosphere, musicMood, isSade };
}

export function sanitizeEditPlan(
  raw,
  {
    projectId,
    projectTitle,
    template,
    durationSec,
    uploadedFiles = [],
    prompt = '',
    voiceoverFile = undefined,
  },
) {
  const fps = template.fps || 30;
  const totalFrames = Math.max(90, Math.round(durationSec * fps));
  const mediaFiles = uploadedFiles.filter((f) => f.kind === 'video' || f.kind === 'image');
  const audioFiles = uploadedFiles.filter((f) => f.kind === 'audio');
  const mediaMap = new Map(mediaFiles.map((f) => [`project_assets/${f.filename}`, f]));
  const hints = inferFromPrompt(prompt, template);

  const gradePreset = VALID_GRADES.has(raw?.colorGrade?.preset)
    ? raw.colorGrade.preset
    : hints.grade;
  const vignette = Number.isFinite(Number(raw?.colorGrade?.vignette))
    ? Math.max(0, Math.min(1, Number(raw.colorGrade.vignette)))
    : 0.35;
  const grain = Number.isFinite(Number(raw?.colorGrade?.grain))
    ? Math.max(0, Math.min(1, Number(raw.colorGrade.grain)))
    : 0.12;

  const atmosphere = VALID_ATMO.has(raw?.atmosphere) ? raw.atmosphere : hints.atmosphere;

  // Prefer user-uploaded audio if present, otherwise auto-synthesized musicMood
  let musicFile = raw?.musicFile && uploadedFiles.some((f) => `project_assets/${f.filename}` === raw.musicFile)
    ? raw.musicFile
    : audioFiles.length > 0
      ? `project_assets/${audioFiles[0].filename}`
      : undefined;

  let musicMood = VALID_MOODS.has(raw?.musicMood) ? raw.musicMood : hints.musicMood;
  if (!musicFile && musicMood !== 'none') {
    musicFile = 'project_assets/bgm_auto.m4a';
  }

  let rawClips = Array.isArray(raw?.clips) ? raw.clips : [];
  if (rawClips.length === 0) {
    // Build clean clips directly from the user's actual uploaded videos & photos
    const count = Math.max(
      mediaFiles.length || 3,
      Math.min(12, Math.round(durationSec / (template.clipDurationSec || 3.2))),
    );
    const motions = ['zoomIn', 'zoomOut', 'panLeft', 'panRight'];
    rawClips = Array.from({ length: count }, (_, i) => {
      const f = mediaFiles.length > 0 ? mediaFiles[i % mediaFiles.length] : null;
      return {
        durationSec: durationSec / count,
        mediaType: f ? f.kind : 'title',
        mediaFile: f ? `project_assets/${f.filename}` : undefined,
        trimStartSec: f?.kind === 'video' ? 0 : undefined,
        motion: motions[i % motions.length],
        transition: i === 0 ? 'crossfade' : 'crossfade',
        overlayText: !f && i === 0 ? projectTitle : '',
        overlayPosition: !f && i === 0 ? 'center' : 'none',
        overlayStyle: 'minimal-sans',
      };
    });
  }

  const maxClips = Math.max(2, Math.floor(totalFrames / 45));
  if (rawClips.length > maxClips) rawClips = rawClips.slice(0, maxClips);

  const weights = rawClips.map((c) => {
    const d = Number(c?.durationSec);
    return Number.isFinite(d) && d > 0 ? Math.max(1.5, Math.min(10, d)) : template.clipDurationSec || 3.2;
  });
  const wSum = weights.reduce((a, b) => a + b, 0) || 1;

  let cursor = 0;
  const motions = ['zoomIn', 'zoomOut', 'panLeft', 'panRight'];
  const clips = rawClips.map((c, idx) => {
    const isLast = idx === rawClips.length - 1;
    const durFrames = isLast
      ? Math.max(45, totalFrames - cursor)
      : Math.max(45, Math.round((weights[idx] / wSum) * totalFrames));

    let mediaFile = c?.mediaFile ? String(c.mediaFile).trim() : undefined;
    let fileMeta = mediaFile ? mediaMap.get(mediaFile) : undefined;

    // Fallback: match by basename or rotate through real uploaded media so we never render empty black screens
    if (!fileMeta && mediaFile) {
      const base = mediaFile.split('/').pop();
      for (const [k, v] of mediaMap.entries()) {
        if (v.originalName === base || v.filename === base || k.endsWith(`/${base}`)) {
          mediaFile = k;
          fileMeta = v;
          break;
        }
      }
    }
    if (!fileMeta && mediaFiles.length > 0 && c?.mediaType !== 'title') {
      const pick = mediaFiles[idx % mediaFiles.length];
      mediaFile = `project_assets/${pick.filename}`;
      fileMeta = pick;
    }

    const mediaType = fileMeta ? fileMeta.kind : 'title';
    const maxTrim =
      fileMeta?.kind === 'video' && fileMeta.durationSec
        ? Math.max(0, fileMeta.durationSec - durFrames / fps)
        : 0;
    const trimStartSec =
      mediaType === 'video'
        ? Number(Math.max(0, Math.min(maxTrim, Number(c?.trimStartSec) || 0)).toFixed(2))
        : undefined;

    const overlayText = c?.overlayText ? String(c.overlayText).trim().slice(0, 70) : undefined;
    const overlaySubtext = c?.overlaySubtext ? String(c.overlaySubtext).trim().slice(0, 110) : undefined;
    const overlayPosition =
      overlayText && VALID_POS.has(c?.overlayPosition)
        ? c.overlayPosition
        : overlayText
          ? idx === 0
            ? 'center'
            : 'bottom'
          : 'none';

    const clip = {
      id: `clip-${idx + 1}`,
      fromFrame: cursor,
      durationInFrames: durFrames,
      mediaType,
      ...(mediaFile && fileMeta ? { mediaFile } : {}),
      ...(trimStartSec !== undefined ? { trimStartSec } : {}),
      muteClipAudio: c?.muteClipAudio !== false,
      motion: VALID_MOTIONS.has(c?.motion) ? c.motion : motions[idx % motions.length],
      transition: VALID_TRANS.has(c?.transition) ? c.transition : 'crossfade',
      ...(overlayText ? { overlayText } : {}),
      ...(overlaySubtext ? { overlaySubtext } : {}),
      overlayPosition,
      overlayStyle: VALID_STYLES.has(c?.overlayStyle) ? c.overlayStyle : 'minimal-sans',
    };
    cursor += durFrames;
    return clip;
  });

  const finalTotal = clips.reduce((acc, c) => acc + c.durationInFrames, 0);

  return {
    projectId,
    title: String(raw?.title || projectTitle).slice(0, 80),
    templateId: template.id,
    aspectRatio: template.aspectRatio,
    fps,
    durationInFrames: finalTotal,
    colorGrade: {
      preset: gradePreset,
      vignette: Number(vignette.toFixed(2)),
      grain: Number(grain.toFixed(2)),
    },
    atmosphere,
    musicMood,
    ...(musicFile ? { musicFile } : {}),
    musicVolume: 0.38,
    ...(voiceoverFile ? { voiceoverFile } : {}),
    clips,
  };
}

// Keep alias for compatibility
export const sanitizeStoryboard = sanitizeEditPlan;

export async function generateStoryboard({
  projectId,
  projectTitle,
  prompt,
  templateId,
  durationSec = 20,
  transcriptText = '',
  textAttachments = [],
  uploadedFiles = [],
  imageFiles = [],
  audioFile = undefined,
  referenceStyle = null,
  previousPlan = null,
  revisionFeedback = '',
}) {
  const template = getTemplateById(templateId);
  const apiKey = getGeminiApiKey();
  const evrenKeys = getEvrenApiKeys();
  const evrenBaseUrl = getEvrenBaseUrl();

  const allFiles = uploadedFiles.length > 0 ? uploadedFiles : imageFiles;
  const mediaList = allFiles
    .filter((f) => f.kind === 'video' || f.kind === 'image')
    .map(
      (f) =>
        `- mediaFile="project_assets/${f.filename}" | tür=${f.kind} | orijinal="${f.originalName}"${f.durationSec ? ` | süre=${f.durationSec.toFixed(1)}s` : ''}`,
    )
    .join('\n');
  const audioList = allFiles
    .filter((f) => f.kind === 'audio')
    .map((f) => `- "project_assets/${f.filename}" (${f.originalName})`)
    .join('\n');

  const hints = inferFromPrompt(prompt, template);
  const targetClips = Math.max(
    Math.min(12, Math.max(allFiles.filter((f) => f.kind === 'video' || f.kind === 'image').length, 4)),
    Math.round(durationSec / (template.clipDurationSec || 3.2)),
  );

  if (!apiKey && evrenKeys.length === 0) {
    return {
      storyboard: sanitizeEditPlan({}, {
        projectId,
        projectTitle,
        template,
        durationSec,
        uploadedFiles: allFiles,
        prompt,
        voiceoverFile: audioFile,
      }),
      provider: 'offline-fallback',
      model: 'montage-builder',
      warning: 'API anahtarı bulunamadı; yüklenen medya ile otomatik montaj oluşturuldu.',
    };
  }

  const contextDocs = textAttachments
    .map((t) => `--- ${t.originalName} ---\n${t.content.slice(0, 2500)}`)
    .join('\n\n');

  const refBlock = referenceStyle
    ? `\nÖRNEK REFERANS VİDEO STİLİ:\n- Özet: ${referenceStyle.summary}\n- Tempo: ${referenceStyle.pacingSec} sn/klip\n- Kurgu yönlendirmesi: ${referenceStyle.promptDirectives}\n`
    : '';

  const revBlock =
    previousPlan?.clips && revisionFeedback
      ? `\nÖNCEKİ KURGU:\n${JSON.stringify({ colorGrade: previousPlan.colorGrade, atmosphere: previousPlan.atmosphere, musicMood: previousPlan.musicMood, clips: previousPlan.clips.map((c) => ({ mediaFile: c.mediaFile, durationSec: Number((c.durationInFrames / 30).toFixed(1)), motion: c.motion, transition: c.transition, overlayText: c.overlayText })) })}\nREVİZYON İSTEĞİ:\n${revisionFeedback}\n`
      : '';

  const systemPrompt = `Sen profesyonel bir sinematik video kurgu yönetmenisin (CapCut / DaVinci Resolve / Premiere uzmanı).
Görevin: kullanıcının YÜKLEDİĞİ gerçek video ve fotoğrafları bir araya getirerek renk tonlamalı (color graded), geçişli, müzikli ve temiz bir MONTaj kurgusu (JSON) oluşturmaktır.
ÖNEMLİ:
- ASLA slayt, diyagram, tablo, istatistik kartı veya süslü sunum yapma!
- Kullanıcı "sade", "yazısız", "süslü değil" derse overlayText alanlarını BOŞ ("") veya sadece ilk klipte 2-4 kelimelik zarif bir başlık olarak bırak!
- Yüklenen TÜM video ve fotoğrafları adil ve akıcı şekilde kullan. Video sürelerini aşmayacak trimStartSec seç.
- Color grading preset seçenekleri: "none", "winter-cozy", "cinematic-warm", "teal-orange", "moody-dark", "vintage-film", "pastel-soft", "bw-noir", "vivid".
- atmosphere seçenekleri: "none", "snow", "bokeh", "film-dust".
- musicMood seçenekleri: "none", "winter-cozy", "lofi-chill", "cinematic-ambient", "upbeat-minimal". (Kullanıcı noel/kış müziği isterse "winter-cozy" seç!)
- motion seçenekleri: "zoomIn", "zoomOut", "panLeft", "panRight", "static".
- transition seçenekleri: "crossfade", "dipBlack", "zoomCut", "slideLeft", "cut".
- overlayPosition: "none", "bottom", "center", "top".
- overlayStyle: "minimal-sans", "editorial-serif", "cinematic-caps", "subtitle-bar".

SADECE GEÇERLİ JSON DÖNDÜR:
{
  "title": "Kısa Başlık",
  "colorGrade": { "preset": "${hints.grade}", "vignette": 0.35, "grain": 0.12 },
  "atmosphere": "${hints.atmosphere}",
  "musicMood": "${hints.musicMood}",
  "clips": [
    {
      "durationSec": 3.0,
      "mediaType": "video",
      "mediaFile": "project_assets/dosya.mp4",
      "trimStartSec": 0,
      "muteClipAudio": true,
      "motion": "zoomIn",
      "transition": "crossfade",
      "overlayText": "",
      "overlayPosition": "none",
      "overlayStyle": "minimal-sans"
    }
  ]
}`;

  const userPrompt = `PROJE: ${projectTitle}
FORMAT: ${template.aspectRatio}
HEDEF SÜRE: ${durationSec} sn (yaklaşık ${targetClips} klip)

KULLANICI İSTEĞİ:
${prompt || 'Yüklenen video ve fotoğraflardan sade, sinematik, akıcı bir kurgu oluştur.'}

YÜKLENEN VİDEO VE FOTOĞRAFLAR:
${mediaList || '(Henüz medya yüklenmedi — zarif başlık klipleri oluştur)'}

YÜKLENEN MÜZİK/SES DOSYALARI:
${audioList || '(Yok — musicMood ile otomatik arka plan müziği üretilecek)'}

${transcriptText ? `TRANSKRİPT:\n${transcriptText.slice(0, 3000)}\n` : ''}
${contextDocs ? `METİN NOTLARI:\n${contextDocs}\n` : ''}
${refBlock}
${revBlock}`;

  let lastError = null;
  let geminiError = null;

  if (apiKey) {
    for (const model of GEMINI_MODELS) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(25000),
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
              generationConfig: { temperature: 0.65, responseMimeType: 'application/json' },
            }),
          },
        );
        if (!res.ok) {
          lastError = new Error(`Gemini ${model} (${res.status})`);
          continue;
        }
        const data = await res.json();
        const txt = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
        if (!txt) continue;
        const parsed = JSON.parse(extractJsonText(txt));
        return {
          storyboard: sanitizeEditPlan(parsed, {
            projectId,
            projectTitle,
            template,
            durationSec,
            uploadedFiles: allFiles,
            prompt,
            voiceoverFile: audioFile,
          }),
          provider: 'gemini',
          model,
          warning: null,
        };
      } catch (err) {
        lastError = err;
      }
    }
    geminiError = lastError;
  }

  for (let ki = 0; ki < evrenKeys.length; ki++) {
    for (const model of EVREN_MODELS) {
      try {
        const res = await fetch(`${evrenBaseUrl}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${evrenKeys[ki]}` },
          signal: AbortSignal.timeout(30000),
          body: JSON.stringify({
            model,
            temperature: 0.65,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          }),
        });
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) break;
          continue;
        }
        const data = await res.json();
        const txt = data?.choices?.[0]?.message?.content || '';
        if (!txt) continue;
        const parsed = JSON.parse(extractJsonText(txt));
        return {
          storyboard: sanitizeEditPlan(parsed, {
            projectId,
            projectTitle,
            template,
            durationSec,
            uploadedFiles: allFiles,
            prompt,
            voiceoverFile: audioFile,
          }),
          provider: 'evren',
          model,
          warning: geminiError ? 'Gemini yerine Evren LLM kullanıldı.' : null,
        };
      } catch (err) {
        lastError = err;
      }
    }
  }

  return {
    storyboard: sanitizeEditPlan({}, {
      projectId,
      projectTitle,
      template,
      durationSec,
      uploadedFiles: allFiles,
      prompt,
      voiceoverFile: audioFile,
    }),
    provider: 'offline-fallback',
    model: 'montage-builder',
    warning: `AI çağrıları başarısız oldu (${lastError?.message || 'bilinmeyen hata'}); yüklenen medya ile otomatik montaj oluşturuldu.`,
  };
}
