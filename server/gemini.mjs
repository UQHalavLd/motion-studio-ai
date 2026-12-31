import { getEvrenApiKeys, getEvrenBaseUrl, getGeminiApiKey } from './env.mjs';
import { getTemplateById } from './templates.mjs';

const VALID_STAGES = new Set(['cream', 'lilac', 'espresso']);
const VALID_TYPES = new Set([
  'typography',
  'cards',
  'diagram',
  'table',
  'stats',
  'timeline',
  'quote',
  'media',
]);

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

const ACCENT_CYCLE = ['#D95D39', '#4D735E', '#B87D2B', '#6E5B88', '#3B6F8C'];

function extractJsonText(raw) {
  const trimmed = String(raw || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}

function deriveSmartHeading(s, projectTitle, idx) {
  const candidates = [
    s?.heading,
    s?.tableTitle,
    s?.cards?.[0]?.title,
    s?.diagramNodes?.[0]?.label,
    s?.timelineItems?.[0]?.title,
    s?.stats?.[0]?.label,
    s?.quoteText ? String(s.quoteText).split(/\s+/).slice(0, 6).join(' ') : '',
    projectTitle,
  ];
  for (const c of candidates) {
    const t = String(c || '').trim();
    if (t) return t.slice(0, 120);
  }
  return `Bölüm ${idx + 1}`;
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
        subtitle: 'Prompt içeriğine göre oluşturulan sahne planı.',
      },
    ];
  }

  const maxScenes = Math.max(2, Math.floor(totalFrames / 75));
  if (rawScenes.length > maxScenes) {
    rawScenes = rawScenes.slice(0, maxScenes);
  }

  const weights = rawScenes.map((s) => {
    const d = Number(s?.durationSec);
    return Number.isFinite(d) && d > 0 ? Math.max(2.5, Math.min(8, d)) : template.sceneDurationSec || 4;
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
    const heading = deriveSmartHeading(s, projectTitle, idx);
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
        title: String(c?.title || `Başlık ${ci + 1}`).slice(0, 48),
        subtitle: String(c?.subtitle || '').slice(0, 120),
        metric: c?.metric ? String(c.metric).slice(0, 24) : undefined,
        progressValue:
          typeof c?.progressValue === 'number'
            ? Math.max(0, Math.min(100, Math.round(c.progressValue)))
            : undefined,
        accentColor: ACCENT_CYCLE[ci % ACCENT_CYCLE.length],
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
      const validNodes = nodes
        .filter((n) => n && String(n.label || '').trim())
        .slice(0, 5)
        .map((n, ni) => ({
          id: `s${idx + 1}-n${ni + 1}`,
          label: String(n.label).trim().slice(0, 22),
          sublabel: n.sublabel ? String(n.sublabel).trim().slice(0, 26) : undefined,
          color: n.color || ACCENT_CYCLE[ni % ACCENT_CYCLE.length],
          delay: 5 + ni * 11,
        }));
      if (validNodes.length >= 2) {
        clean.diagramNodes = validNodes;
      } else {
        clean.type = 'typography';
      }
    } else if (type === 'stats') {
      const rawStats = Array.isArray(s?.stats) ? s.stats : [];
      const validStats = rawStats
        .filter((st) => st && String(st.value || '').trim() && String(st.label || '').trim())
        .slice(0, 4)
        .map((st, si) => ({
          value: String(st.value).trim().slice(0, 18),
          label: String(st.label).trim().slice(0, 34),
          note: st.note ? String(st.note).trim().slice(0, 80) : undefined,
          progress:
            typeof st.progress === 'number'
              ? Math.max(0, Math.min(100, Math.round(st.progress)))
              : undefined,
          accentColor: st.accentColor || ACCENT_CYCLE[si % ACCENT_CYCLE.length],
        }));
      if (validStats.length >= 1) {
        clean.stats = validStats;
      } else {
        clean.type = 'typography';
      }
    } else if (type === 'timeline') {
      const rawItems = Array.isArray(s?.timelineItems) ? s.timelineItems : [];
      const validItems = rawItems
        .filter((it) => it && String(it.title || '').trim())
        .slice(0, 4)
        .map((it, ti) => ({
          step: String(it.step || `ADIM 0${ti + 1}`).trim().slice(0, 20),
          title: String(it.title).trim().slice(0, 42),
          detail: it.detail ? String(it.detail).trim().slice(0, 100) : undefined,
        }));
      if (validItems.length >= 2) {
        clean.timelineItems = validItems;
      } else {
        clean.type = 'typography';
      }
    } else if (type === 'quote') {
      const qt = String(s?.quoteText || s?.subtitle || s?.heading || '').trim();
      if (qt) {
        clean.quoteText = qt.slice(0, 220);
        clean.quoteAuthor = s?.quoteAuthor ? String(s.quoteAuthor).trim().slice(0, 60) : undefined;
      } else {
        clean.type = 'typography';
      }
    } else if (type === 'media') {
      const rawPath = s?.mediaFile ? String(s.mediaFile) : '';
      const matched =
        rawPath && allowedImages.has(rawPath)
          ? rawPath
          : imageFiles.length > 0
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
  const stageOrder = template.stageOrder || ['espresso', 'cream', 'lilac'];

  const scenes = [];
  for (let i = 0; i < count; i++) {
    const line = sentences[i % Math.max(1, sentences.length)] || projectTitle;
    const words = line.split(/\s+/);
    const heading = words.slice(0, 7).join(' ');
    const highlightWord = words.length > 1 ? words[Math.min(2, words.length - 1)] : words[0];

    const scene = {
      durationSec: durationSec / count,
      stageVariant: stageOrder[i % stageOrder.length],
      type: imageFiles.length > 0 && i === count - 2 ? 'media' : i === 0 ? 'typography' : 'cards',
      kicker: `${projectTitle} · ${i + 1}`,
      heading,
      highlightWord,
      highlightStyle: i === 0 ? 'circle' : 'underline',
      subtitle: line,
    };

    if (scene.type === 'cards') {
      const chunk = Math.max(1, Math.ceil(words.length / 3));
      scene.cards = [0, 1, 2].map((ci) => {
        const part = words.slice(ci * chunk, (ci + 1) * chunk).join(' ') || heading;
        return {
          badge: `0${ci + 1}`,
          title: part.slice(0, 32),
          subtitle: line.slice(0, 90),
          highlight: ci === 1,
        };
      });
    } else if (scene.type === 'media' && imageFiles.length > 0) {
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
      warning: 'Gemini ve Evren LLM API anahtarı bulunamadı; prompt metninden şablon üretildi.',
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

  const systemPrompt = `Sen ödüllü bir Türkçe Motion Graphics yönetmenisin.
Kullanıcının promptunu ve varsa dosya/transkript/referans bilgisini, HER ZAMAN konuya özel ve zengin JSON storyboard'a dönüştür. ASLA alakasız sabit kalıp metin ("Dosya & Prompt", "Colab MP4" vb.) yazma!

GÖRSEL KİMLİK KURALLARI:
- Zeminler sadece "cream" (#F3EFE6), "lilac" (#D8D0E5) veya "espresso" (#2B231D) olabilir. Arka arkaya gelen sahnelerde zemin rengini mutlaka değiştir.
- Tempo: Her sahne 3-5 saniye arası (hedef toplam süre: ${durationSec} saniye, yaklaşık ${targetSceneCount} sahne).
- Format: ${template.name} (${template.aspectRatio}).
- Tüm metinler doğal, çarpıcı, hatasız Türkçe olsun.
- HER sahnede "heading" alanı ZORUNLU ve kısa/vurucu (3-7 kelime) olsun. "highlightWord" başlığın içinde geçen TEK bir kritik kelime olsun.

SAHNE TİPLERİ (Çeşitlilik oluştur — promptun içeriğine en uygun olanları seç!):
1. "typography": büyük başlık + kısa alt açıklama
2. "cards": 2-4 kart -> cards: [{ badge, title, subtitle, metric?, highlight? }]
3. "diagram": 2-5 adımlı otomatik hizalanan akış diyagramı -> diagramNodes: [{ label, sublabel }] (KONUYLA İLGİLİ gerçek adımlar yaz!)
4. "table": karşılaştırma tablosu -> tableTitle, tableColumns: [2-3 başlık], tableRows: [{ label, values: [...] }], highlightColumnIndex: 1
5. "stats": büyük sayı/metrik kartları -> stats: [{ value, label, note?, progress? (0-100) }]
6. "timeline": aşamalı zaman çizelgesi -> timelineItems: [{ step, title, detail }] (3-4 adım)
7. "quote": çarpıcı alıntı / ana mesaj kartı -> quoteText, quoteAuthor?
8. "media": yüklenmiş görsel varsa -> mediaFile="project_assets/<filename>", mediaCaption

SADECE GEÇERLİ JSON DÖNDÜR:
{
  "title": "Proje Başlığı",
  "scenes": [
    {
      "durationSec": 4,
      "stageVariant": "espresso",
      "type": "typography",
      "kicker": "KISA ETİKET",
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

${transcriptText ? `SES TRANSKRİPTİ:\n${transcriptText.slice(0, 6000)}\n` : ''}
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
              temperature: 0.72,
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

  // 2) Priority 2: Evren LLM Fallback (Key 1 -> Key 2)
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
            temperature: 0.72,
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

  // 3) Priority 3: Offline fallback derived strictly from user prompt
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
    warning: `AI çağrıları başarısız oldu (${lastError?.message || 'bilinmeyen hata'}); prompt metninden şablon üretildi.`,
  };
}
