import { getEvrenApiKeys, getEvrenBaseUrl, getGeminiApiKey } from './env.mjs';
import { getTemplateById } from './templates.mjs';

const VALID_STAGES = new Set(['cream', 'lilac', 'espresso']);
const VALID_TYPES = new Set(['typography', 'cards', 'diagram', 'table', 'media']);

const GEMINI_MODELS = [
  'gemini-3-flash-preview',
  'gemini-flash-lite-latest',
  'gemini-flash-latest',
];

const EVREN_MODELS = [
  'qwen3.8-flash-next',
  'deepseek-v4.1-flash',
  'auto',
  'gemma-4-26b-moe',
];

function extractJsonText(raw) {
  const trimmed = String(raw || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}

function buildDefaultDiagram(isVertical, heading) {
  const short = (heading || 'Süreç').split(/\s+/).slice(0, 2).join(' ');
  if (isVertical) {
    return {
      nodes: [
        { id: 'n1', x: 420, y: 120, label: '1. Giriş', sublabel: 'Dosya & Fikir', delay: 4, color: '#D95D39' },
        { id: 'n2', x: 420, y: 380, label: `2. ${short}`, sublabel: 'AI Analiz', delay: 18, color: '#4D735E' },
        { id: 'n3', x: 420, y: 640, label: '3. Çıktı', sublabel: 'Colab Render', delay: 32, color: '#B87D2B' },
      ],
      edges: [
        { id: 'e1', d: 'M 420 168 Q 520 250 420 332', startFrame: 12, durationFrames: 20, color: '#D95D39' },
        { id: 'e2', d: 'M 420 428 Q 320 510 420 592', startFrame: 26, durationFrames: 20, color: '#D95D39' },
      ],
    };
  }
  return {
    nodes: [
      { id: 'n1', x: 180, y: 190, label: '1. Girdi', sublabel: 'Dosya & Prompt', delay: 4, color: '#D95D39' },
      { id: 'n2', x: 560, y: 190, label: `2. ${short}`, sublabel: 'AI Planlama', delay: 18, color: '#4D735E' },
      { id: 'n3', x: 940, y: 190, label: '3. Çıktı', sublabel: 'Colab MP4', delay: 32, color: '#B87D2B' },
    ],
    edges: [
      { id: 'e1', d: 'M 294 190 Q 370 115 446 190', startFrame: 12, durationFrames: 20, color: '#D95D39' },
      { id: 'e2', d: 'M 674 190 Q 750 265 826 190', startFrame: 26, durationFrames: 20, color: '#D95D39' },
    ],
  };
}

export function sanitizeStoryboard(raw, {
  projectId,
  projectTitle,
  template,
  durationSec,
  audioFile,
  imageFiles = [],
}) {
  const fps = template.fps || 30;
  const totalFrames = Math.max(90, Math.round(durationSec * fps));
  const isVertical = template.aspectRatio === '9:16';
  const stageOrder = template.stageOrder || ['espresso', 'cream', 'lilac'];
  const allowedImages = new Set(imageFiles.map((f) => `project_assets/${f.filename}`));

  let rawScenes = Array.isArray(raw?.scenes) ? raw.scenes : [];
  if (rawScenes.length === 0) {
    rawScenes = [
      {
        type: 'typography',
        stageVariant: 'espresso',
        kicker: projectTitle,
        heading: projectTitle,
        subtitle: 'Motion Studio AI tarafından oluşturulan sahne planı.',
      },
    ];
  }

  // Clamp scene count so each scene lasts roughly >= 2.5s
  const maxScenes = Math.max(2, Math.floor(totalFrames / 75));
  if (rawScenes.length > maxScenes) {
    rawScenes = rawScenes.slice(0, maxScenes);
  }

  // Compute weights so durations sum EXACTLY to totalFrames
  const weights = rawScenes.map((s) => {
    const d = Number(s?.durationSec);
    return Number.isFinite(d) && d > 0 ? Math.max(2, Math.min(8, d)) : template.sceneDurationSec || 4;
  });
  const weightSum = weights.reduce((a, b) => a + b, 0) || 1;

  let cursor = 0;
  const scenes = rawScenes.map((s, idx) => {
    const isLast = idx === rawScenes.length - 1;
    const durFrames = isLast
      ? Math.max(60, totalFrames - cursor)
      : Math.max(60, Math.round((weights[idx] / weightSum) * totalFrames));

    const stageVariant = VALID_STAGES.has(s?.stageVariant)
      ? s.stageVariant
      : stageOrder[idx % stageOrder.length];

    let type = VALID_TYPES.has(s?.type) ? s.type : 'typography';
    const heading = String(s?.heading || `Sahne ${idx + 1}`).trim().slice(0, 120);
    const kicker = String(s?.kicker || projectTitle).trim().slice(0, 60);
    const subtitle = s?.subtitle ? String(s.subtitle).trim().slice(0, 220) : undefined;
    const highlightWord = s?.highlightWord
      ? String(s.highlightWord).trim().slice(0, 40)
      : undefined;
    const highlightStyle = ['underline', 'circle', 'none'].includes(s?.highlightStyle)
      ? s.highlightStyle
      : idx === 0
        ? 'circle'
        : 'underline';

    const clean = {
      id: `scene-${idx + 1}`,
      fromFrame: cursor,
      durationInFrames: durFrames,
      stageVariant,
      type,
      kicker,
      heading,
      highlightWord,
      highlightStyle,
      subtitle,
    };

    if (type === 'cards') {
      const rawCards = Array.isArray(s?.cards) ? s.cards : [];
      clean.cards = rawCards.slice(0, 4).map((c, ci) => ({
        id: `s${idx + 1}-c${ci + 1}`,
        badge: String(c?.badge || `0${ci + 1}`).slice(0, 28),
        title: String(c?.title || `Madde ${ci + 1}`).slice(0, 48),
        subtitle: String(c?.subtitle || '').slice(0, 120),
        metric: c?.metric ? String(c.metric).slice(0, 24) : undefined,
        progressValue:
          typeof c?.progressValue === 'number'
            ? Math.max(0, Math.min(100, Math.round(c.progressValue)))
            : undefined,
        highlight: Boolean(c?.highlight ?? ci === 1),
      }));
      if (clean.cards.length === 0) clean.type = 'typography';
    } else if (type === 'table') {
      const cols = Array.isArray(s?.tableColumns)
        ? s.tableColumns.map((x) => String(x).slice(0, 28)).slice(0, 4)
        : [];
      const rows = Array.isArray(s?.tableRows)
        ? s.tableRows.slice(0, 5).map((r) => ({
            label: String(r?.label || '-').slice(0, 36),
            values: Array.isArray(r?.values)
              ? r.values.slice(0, Math.max(1, cols.length - 1)).map((v) => String(v).slice(0, 32))
              : [],
          }))
        : [];
      if (cols.length >= 2 && rows.length >= 1) {
        clean.tableTitle = s?.tableTitle ? String(s.tableTitle).slice(0, 60) : undefined;
        clean.tableColumns = cols;
        clean.tableRows = rows.map((r) => {
          const vals = [...r.values];
          while (vals.length < cols.length - 1) vals.push('—');
          return { label: r.label, values: vals };
        });
        clean.highlightColumnIndex =
          typeof s?.highlightColumnIndex === 'number'
            ? Math.min(cols.length - 1, Math.max(1, s.highlightColumnIndex))
            : 1;
      } else {
        clean.type = 'typography';
      }
    } else if (type === 'diagram') {
      const nodes = Array.isArray(s?.diagramNodes) ? s.diagramNodes : [];
      const edges = Array.isArray(s?.diagramEdges) ? s.diagramEdges : [];
      if (nodes.length >= 2 && nodes.length <= 4) {
        // Place nodes cleanly inside our safe viewBox so text never clips
        const fallback = buildDefaultDiagram(isVertical, heading);
        clean.diagramNodes = nodes.slice(0, 3).map((n, ni) => ({
          id: `s${idx + 1}-n${ni + 1}`,
          x: fallback.nodes[ni]?.x ?? 560,
          y: fallback.nodes[ni]?.y ?? 190,
          label: String(n?.label || fallback.nodes[ni]?.label || `Adım ${ni + 1}`).slice(0, 20),
          sublabel: String(n?.sublabel || fallback.nodes[ni]?.sublabel || '').slice(0, 24),
          color: n?.color || fallback.nodes[ni]?.color || '#D95D39',
          delay: 6 + ni * 14,
        }));
        clean.diagramEdges =
          edges.length >= 1
            ? fallback.edges.slice(0, clean.diagramNodes.length - 1)
            : fallback.edges.slice(0, clean.diagramNodes.length - 1);
      } else {
        const fallback = buildDefaultDiagram(isVertical, heading);
        clean.diagramNodes = fallback.nodes;
        clean.diagramEdges = fallback.edges;
      }
    } else if (type === 'media') {
      const rawPath = s?.mediaFile ? String(s.mediaFile) : '';
      const matched =
        rawPath && allowedImages.has(rawPath)
          ? rawPath
          : imageFiles[idx % Math.max(1, imageFiles.length)]
            ? `project_assets/${imageFiles[idx % imageFiles.length].filename}`
            : null;
      if (matched) {
        clean.mediaFile = matched;
        clean.mediaCaption = s?.mediaCaption ? String(s.mediaCaption).slice(0, 120) : subtitle;
      } else {
        clean.type = 'typography';
      }
    }

    cursor += durFrames;
    return clean;
  });

  // Guarantee exact totalFrames matching last scene
  const finalTotal = scenes.reduce((acc, s) => acc + s.durationInFrames, 0);

  return {
    projectId,
    title: String(raw?.title || projectTitle).slice(0, 80),
    templateId: template.id,
    aspectRatio: template.aspectRatio,
    fps,
    durationInFrames: finalTotal,
    ...(audioFile ? { audioFile } : {}),
    scenes,
  };
}

function buildOfflineFallback({ prompt, projectTitle, template, durationSec, imageFiles }) {
  const sentences = String(prompt || projectTitle)
    .split(/[.!?\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const count = Math.max(3, Math.min(8, Math.round(durationSec / (template.sceneDurationSec || 4))));
  const types = template.recommendedTypes || ['typography', 'cards', 'diagram', 'table'];
  const stageOrder = template.stageOrder || ['espresso', 'cream', 'lilac'];

  const scenes = [];
  for (let i = 0; i < count; i++) {
    const type =
      imageFiles.length > 0 && i === count - 2
        ? 'media'
        : types[i % types.length];
    const line = sentences[i % Math.max(1, sentences.length)] || projectTitle;
    const words = line.split(/\s+/);
    const heading = words.slice(0, 7).join(' ');
    const highlightWord = words.length > 1 ? words[Math.min(2, words.length - 1)] : words[0];

    const scene = {
      durationSec: durationSec / count,
      stageVariant: stageOrder[i % stageOrder.length],
      type,
      kicker: `${projectTitle} · ${i + 1}`,
      heading,
      highlightWord,
      highlightStyle: i === 0 ? 'circle' : 'underline',
      subtitle: line,
    };

    if (type === 'cards') {
      scene.cards = [
        { badge: '01 · ADIM', title: 'Hızlı Başlangıç', subtitle: 'Fikrini ve dosyalarını projeye ekle.', metric: 'Adım 1' },
        { badge: '02 · ADIM', title: 'AI Kurgu', subtitle: 'Ritimli sahneler otomatik hazırlanır.', metric: 'Gemini', highlight: true },
        { badge: '03 · ADIM', title: 'Colab Render', subtitle: 'Örnekten sonra Full HD çıktı al.', metric: 'HD MP4' },
      ];
    } else if (type === 'table') {
      scene.tableTitle = 'Özet Karşılaştırma';
      scene.tableColumns = ['Özellik', 'Motion Studio AI', 'Geleneksel'];
      scene.tableRows = [
        { label: 'Hazırlık Süresi', values: ['Dakikalar', 'Saatler'] },
        { label: 'Görsel Tutarlılık', values: ['Otomatik Kimlik', 'Manuel'] },
        { label: 'Render Yükü', values: ['Google Colab', 'Yerel PC'] },
      ];
      scene.highlightColumnIndex = 1;
    } else if (type === 'media' && imageFiles.length > 0) {
      scene.mediaFile = `project_assets/${imageFiles[0].filename}`;
      scene.mediaCaption = line;
    }
    scenes.push(scene);
  }

  return { title: projectTitle, scenes };
}

export async function generateStoryboard({
  projectId,
  projectTitle,
  prompt,
  templateId,
  durationSec = 20,
  transcriptText = '',
  textAttachments = [],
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

  const targetSceneCount = Math.max(
    3,
    Math.min(18, Math.round(durationSec / (template.sceneDurationSec || 4))),
  );

  if (!apiKey && evrenKeys.length === 0) {
    const raw = buildOfflineFallback({
      prompt,
      projectTitle,
      template,
      durationSec,
      imageFiles,
    });
    return {
      storyboard: sanitizeStoryboard(raw, {
        projectId,
        projectTitle,
        template,
        durationSec,
        audioFile,
        imageFiles,
      }),
      provider: 'offline-fallback',
      model: 'template-engine',
      warning: 'Gemini ve Evren LLM API anahtarı bulunamadı; şablon motoru kullanıldı.',
    };
  }

  const imageListDesc =
    imageFiles.length > 0
      ? imageFiles.map((f) => `- project_assets/${f.filename} (original: ${f.originalName})`).join('\n')
      : 'Yok';

  const contextDocs = textAttachments
    .map((t) => `--- ${t.originalName} ---\n${t.content.slice(0, 3500)}`)
    .join('\n\n');

  const revisionBlock =
    previousPlan && revisionFeedback
      ? `\nÖNCEKİ PLAN:\n${JSON.stringify(previousPlan.scenes.map((s) => ({
          id: s.id,
          type: s.type,
          stageVariant: s.stageVariant,
          heading: s.heading,
          subtitle: s.subtitle,
        })), null, 2)}\n\nKULLANICI REVİZYON TALEBİ:\n${revisionFeedback}\nLütfen önceki planı bu revizyon talebine göre güncelle!\n`
      : '';

  const referenceBlock = referenceStyle
    ? `\nREFERANS ÖRNEK VİDEO STİL ŞABLONU (BU VİDEOYA BENZER KURGULA):\n- Kaynak: ${referenceStyle.sourceLabel}\n- Özet: ${referenceStyle.summary}\n- Ortalama sahne hızı: ${referenceStyle.pacingSec} sn\n- Açılış kancası: ${referenceStyle.hookStyle}\n- Görsel stil: ${referenceStyle.visualStyle}\n- Zemin ağırlığı: ${referenceStyle.colorMood}\n- Örnek yapı akışı: ${(referenceStyle.structureOutline || []).join(' | ')}\n- Kurgu talimatları: ${referenceStyle.promptDirectives}\n`
    : '';

  const systemPrompt = `Sen profesyonel bir Türkçe Motion Graphics yönetmenisin.
Kullanıcının promptunu ve varsa dosya/transkript içeriğini, Remotion'da render edilecek JSON storyboard şemasına dönüştür.

GÖRSEL KİMLİK KURALLARI (KESİN):
- Zeminler sadece "cream" (#F3EFE6), "lilac" (#D8D0E5) veya "espresso" (#2B231D) olabilir. Arka arkaya gelen sahnelerde zemin rengini değiştir.
- Tempo: Her sahne 3-5 saniye arası (hedef toplam süre: ${durationSec} saniye, yaklaşık ${targetSceneCount} sahne).
- Şablon: ${template.name} (${template.aspectRatio}). Önerilen sahne tipleri: ${template.recommendedTypes.join(', ')}.
- Tüm metinler doğal, çarpıcı, hatasız Türkçe olsun. Başlıklar kısa ve vurucu olsun (3-8 kelime).
- "highlightWord" başlığın içinde geçen TEK bir kritik kelime olsun.
- Yalnızca şu sahne tiplerini kullan:
  1. "typography": büyük başlık + kısa alt açıklama
  2. "cards": 2 veya 3 adet kart (cards: [{ badge, title, subtitle, metric?, highlight? }])
  3. "table": karşılaştırma tablosu (tableTitle, tableColumns: [2-3 başlık], tableRows: [{ label, values: [...] }], highlightColumnIndex: 1)
  4. "diagram": 3 adımlı oklarla bağlı diyagram (diagramNodes: [{ label, sublabel }])
  5. "media": yüklenmiş bir görsel varsa mediaFile="project_assets/<filename>", mediaCaption

SADECE GEÇERLİ JSON DÖNDÜR. Format:
{
  "title": "Proje Başlığı",
  "scenes": [
    {
      "durationSec": 4,
      "stageVariant": "espresso",
      "type": "typography",
      "kicker": "ÜST ETİKET",
      "heading": "Çarpıcı Başlık",
      "highlightWord": "Çarpıcı",
      "highlightStyle": "circle",
      "subtitle": "Kısa açıklama"
    }
  ]
}`;

  const userPrompt = `PROJE BAŞLIĞI: ${projectTitle}
ŞABLON: ${template.name} (${template.aspectRatio})
HEDEF SÜRE: ${durationSec} saniye

KULLANICI PROMPTU:
${prompt || 'Yüklenen içeriği kullanarak etkileyici bir motion graphics video oluştur.'}

YÜKLENEN GÖRSELLER:
${imageListDesc}

${transcriptText ? `SES TRANSKRİPTİ (özet/tam):\n${transcriptText.slice(0, 6000)}\n` : ''}
${contextDocs ? `YÜKLENEN METİN DOSYALARI:\n${contextDocs}\n` : ''}
${referenceBlock}
${revisionBlock}`;

  let lastError = null;
  let geminiError = null;

  // 1) Priority 1: Gemini
  if (apiKey) {
    for (const model of GEMINI_MODELS) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(25000),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: {
              temperature: 0.7,
              responseMimeType: 'application/json',
            },
          }),
        });

        if (!res.ok) {
          const errText = await res.text();
          lastError = new Error(`Gemini ${model} (${res.status}): ${errText.slice(0, 240)}`);
          continue;
        }

        const data = await res.json();
        const text =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || '')
            .join('') || '';
        if (!text) {
          lastError = new Error(`Gemini ${model} boş yanıt döndürdü.`);
          continue;
        }

        const parsed = JSON.parse(extractJsonText(text));
        return {
          storyboard: sanitizeStoryboard(parsed, {
            projectId,
            projectTitle,
            template,
            durationSec,
            audioFile,
            imageFiles,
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

  // 2) Priority 2: Evren LLM Fallback (Key 1 -> Key 2, OpenAI-compatible)
  for (let ki = 0; ki < evrenKeys.length; ki++) {
    const evrenKey = evrenKeys[ki];
    for (const model of EVREN_MODELS) {
      try {
        const url = `${evrenBaseUrl}/chat/completions`;
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${evrenKey}`,
          },
          signal: AbortSignal.timeout(30000),
          body: JSON.stringify({
            model,
            temperature: 0.7,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          }),
        });

        if (!res.ok) {
          const errText = await res.text();
          lastError = new Error(`Evren key#${ki + 1} ${model} (${res.status}): ${errText.slice(0, 240)}`);
          if (res.status === 401 || res.status === 403) break;
          continue;
        }

        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content || '';
        if (!text) {
          lastError = new Error(`Evren key#${ki + 1} ${model} boş yanıt döndürdü.`);
          continue;
        }

        const parsed = JSON.parse(extractJsonText(text));
        return {
          storyboard: sanitizeStoryboard(parsed, {
            projectId,
            projectTitle,
            template,
            durationSec,
            audioFile,
            imageFiles,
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

  // 3) Priority 3: Offline fallback if Gemini and all Evren keys/models fail
  const fallbackRaw = buildOfflineFallback({
    prompt,
    projectTitle,
    template,
    durationSec,
    imageFiles,
  });
  return {
    storyboard: sanitizeStoryboard(fallbackRaw, {
      projectId,
      projectTitle,
      template,
      durationSec,
      audioFile,
      imageFiles,
    }),
    provider: 'offline-fallback',
    model: 'template-engine',
    warning: `AI çağrıları başarısız oldu (${lastError?.message || 'bilinmeyen hata'}); şablon motoru kullanıldı.`,
  };
}
