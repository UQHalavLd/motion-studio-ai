export const COLOR_GRADE_PRESETS = [
  { id: 'none', label: 'Doğal (Filtresiz)' },
  { id: 'winter-cozy', label: 'Sıcak Kış / Noel' },
  { id: 'cinematic-warm', label: 'Sinematik Sıcak' },
  { id: 'teal-orange', label: 'Teal & Orange' },
  { id: 'moody-dark', label: 'Karanlık Moody' },
  { id: 'vintage-film', label: 'Vintage Film' },
  { id: 'pastel-soft', label: 'Yumuşak Pastel' },
  { id: 'bw-noir', label: 'Siyah Beyaz Noir' },
  { id: 'vivid', label: 'Canlı & Parlak' },
];

export const ATMOSPHERE_PRESETS = [
  { id: 'none', label: 'Yok (Sade)' },
  { id: 'snow', label: 'Hafif Kar Yağışı' },
  { id: 'bokeh', label: 'Sıcak Bokeh Işıklar' },
  { id: 'film-dust', label: 'Film Tozu' },
];

export const MUSIC_MOODS = [
  { id: 'none', label: 'Müzik Yok' },
  { id: 'winter-cozy', label: 'Kış / Noel (Otomatik)' },
  { id: 'lofi-chill', label: 'Lo-Fi Chill (Otomatik)' },
  { id: 'cinematic-ambient', label: 'Sinematik Ambient (Otomatik)' },
  { id: 'upbeat-minimal', label: 'Sade Dinamik (Otomatik)' },
];

export const TEMPLATES = [
  {
    id: 'winter-cozy-9x16',
    name: 'Kış / Noel Mood',
    badge: '9:16 · Reels',
    aspectRatio: '9:16',
    width: 1080,
    height: 1920,
    fps: 30,
    clipDurationSec: 3.2,
    defaultGrade: 'winter-cozy',
    defaultAtmosphere: 'snow',
    defaultMusicMood: 'winter-cozy',
    description:
      'Sıcak altın/kış renk tonlaması, hafif kar yağışı, yumuşak Noel kış müziği ve sade geçişli dikey montaj.',
    samplePrompt:
      'Elimdeki görsel ve videolarla süslü olmayan, biraz sıcak kış color gradingli, hafif kar dokulu, arkada çıtır noel kış müzikli sade ve huzurlu bir video kurgula.',
  },
  {
    id: 'cinematic-9x16',
    name: 'Sinematik Reels / Shorts',
    badge: '9:16 · Dikey',
    aspectRatio: '9:16',
    width: 1080,
    height: 1920,
    fps: 30,
    clipDurationSec: 3.0,
    defaultGrade: 'teal-orange',
    defaultAtmosphere: 'none',
    defaultMusicMood: 'cinematic-ambient',
    description:
      'Akıcı crossfade ve yavaş zoom hareketleriyle tam ekran dikey sinematik fotoğraf/video kurgusu.',
    samplePrompt:
      'Yüklediğim görüntüleri sinematik geçişler ve hafif color grading ile akıcı bir Reels videosu haline getir, yazı minimum olsun.',
  },
  {
    id: 'cinematic-16x9',
    name: 'Sinematik Vlog / Film',
    badge: '16:9 · Yatay',
    aspectRatio: '16:9',
    width: 1920,
    height: 1080,
    fps: 30,
    clipDurationSec: 4.0,
    defaultGrade: 'cinematic-warm',
    defaultAtmosphere: 'none',
    defaultMusicMood: 'cinematic-ambient',
    description:
      'Geniş ekran YouTube/vlog montajı. Yumuşak kamera hareketleri, sıcak film tonu ve sakin ritim.',
    samplePrompt:
      'Görsellerim ve videolarımla geniş ekran, sıcak film tonlu, sade ve akıcı bir seyahat/vlog montajı oluştur.',
  },
  {
    id: 'fast-cut-9x16',
    name: 'Dinamik Hızlı Kesim',
    badge: '9:16 · Ritmik',
    aspectRatio: '9:16',
    width: 1080,
    height: 1920,
    fps: 30,
    clipDurationSec: 2.0,
    defaultGrade: 'vivid',
    defaultAtmosphere: 'none',
    defaultMusicMood: 'upbeat-minimal',
    description:
      'Enerjik 1.8–2.5 saniyelik tempolu kesimler, canlı renkler ve zoom geçişleriyle dikkat çekici montaj.',
    samplePrompt:
      'Tüm klip ve fotoğraflardan hızlı kesimli, canlı renkli ve enerjik bir highlight videosu oluştur.',
  },
  {
    id: 'minimal-16x9',
    name: 'Sade & Minimalist Kurgu',
    badge: '16:9 · Temiz',
    aspectRatio: '16:9',
    width: 1920,
    height: 1080,
    fps: 30,
    clipDurationSec: 3.8,
    defaultGrade: 'vintage-film',
    defaultAtmosphere: 'none',
    defaultMusicMood: 'lofi-chill',
    description:
      'Gereksiz efekt ve metinlerden arındırılmış, vintage film dokulu temiz görsel akış.',
    samplePrompt:
      'Ekranda neredeyse hiç yazı olmasın, sadece görsel ve videolarım vintage film rengi ve lo-fi müzikle aksın.',
  },
];

export function getTemplateById(id) {
  return TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];
}
