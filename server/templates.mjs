export const TEMPLATES = [
  {
    id: 'editorial-16x9',
    name: 'Editorial Motion Graphics',
    badge: '16:9 · YouTube',
    aspectRatio: '16:9',
    width: 1920,
    height: 1080,
    fps: 30,
    sceneDurationSec: 4,
    description:
      'Sıcak krem, pastel lila ve koyu kahve zeminler. 3-5 sn ritim, yaylı bilgi kartları, oklu SVG eğrileri ve karşılaştırma tabloları.',
    recommendedTypes: ['typography', 'cards', 'diagram', 'table'],
    accentColor: '#D95D39',
    stageOrder: ['espresso', 'cream', 'lilac', 'cream'],
    samplePrompt:
      'Yapay zeka destekli yeni çalışma asistanımızı tanıtan 24 saniyelik enerjik bir YouTube videosu yap. Girişte güçlü başlık, ardından 3 özellik kartı, süreç diyagramı ve ücretsiz vs pro karşılaştırma tablosu olsun.',
  },
  {
    id: 'shorts-9x16',
    name: 'Viral Shorts / Reels',
    badge: '9:16 · Dikey',
    aspectRatio: '9:16',
    width: 1080,
    height: 1920,
    fps: 30,
    sceneDurationSec: 3,
    description:
      'Dikey telefon formatı. Hızlı 3 saniyelik geçişler, büyük serif kancalar, dikey kart yığını ve el çizimi mercan yuvarlak vurgular.',
    recommendedTypes: ['typography', 'cards', 'typography', 'cards'],
    accentColor: '#D95D39',
    stageOrder: ['espresso', 'cream', 'lilac', 'espresso'],
    samplePrompt:
      'Günde 2 saat odaklanarak nasıl daha fazla iş bitirirsin? 18 saniyelik hızlı bir Reels/Shorts videosu oluştur: vurucu hook, 3 altın kural ve kapanış çağrısı.',
  },
  {
    id: 'data-table-16x9',
    name: 'Veri & Karşılaştırma',
    badge: '16:9 · Analiz',
    aspectRatio: '16:9',
    width: 1920,
    height: 1080,
    fps: 30,
    sceneDurationSec: 5,
    description:
      'KPI kartları, büyük metrikler, net karşılaştırma tabloları ve özet çıkarımlar için kurumsal/editorial veri sunum şablonu.',
    recommendedTypes: ['typography', 'table', 'cards', 'table'],
    accentColor: '#D95D39',
    stageOrder: ['cream', 'espresso', 'lilac', 'cream'],
    samplePrompt:
      'Geleneksel özel ders ile online yapay zeka koçluğunu maliyet, zaman ve verimlilik açısından karşılaştıran 20 saniyelik veri odaklı bir video hazırla.',
  },
  {
    id: 'diagram-flow-16x9',
    name: 'Akış & Diyagram Anlatımı',
    badge: '16:9 · Süreç',
    aspectRatio: '16:9',
    width: 1920,
    height: 1080,
    fps: 30,
    sceneDurationSec: 4.5,
    description:
      'Adım adım süreçleri, mimariyi veya neden-sonuç ilişkilerini ucu okla biten animasyonlu SVG eğrileriyle anlat.',
    recommendedTypes: ['typography', 'diagram', 'cards', 'diagram'],
    accentColor: '#D95D39',
    stageOrder: ['lilac', 'cream', 'espresso', 'lilac'],
    samplePrompt:
      'Bir YouTube videosunun fikir aşamasından otomatik kurguya ve Colab render çıktısına kadar olan 4 adımlı üretim hattını oklarla bağlı diyagramlarla anlat.',
  },
  {
    id: 'kinetic-hook-16x9',
    name: 'Kinetik Tipografi & Tanıtım',
    badge: '16:9 · Promo',
    aspectRatio: '16:9',
    width: 1920,
    height: 1080,
    fps: 30,
    sceneDurationSec: 3.5,
    description:
      'Büyük yüksek kontrastlı Playfair Display başlıklar, el çizimi alt çizgi ve yuvarlak vurgularla çarpıcı duyuru ve intro videoları.',
    recommendedTypes: ['typography', 'typography', 'cards', 'typography'],
    accentColor: '#D95D39',
    stageOrder: ['espresso', 'lilac', 'cream', 'espresso'],
    samplePrompt:
      'Yeni ürün lansmanı için 15 saniyelik sade, şık ve tipografi ağırlıklı bir tanıtım videosu hazırla.',
  },
];

export function getTemplateById(id) {
  return TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];
}
