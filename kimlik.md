# Görsel Kimlik ve Kurgu Kuralları (Motion Graphics Tarzı)

## 1. Renk Paleti ve Tipografi
- **Arka Planlar:** Sahne geçişlerine göre sıcak krem (`#F3EFE6`), açık pastel lila (`#D8D0E5`) veya koyu kahve (`#2B231D`) düz/hafif dokulu zeminler kullan.
- **Metinler:** Başlıklarda yüksek kontrastlı klasik Serif font (Playfair Display veya Georgia), açıklama ve etiketlerde temiz Sans-Serif (Inter) kullan.
- **Vurgu Rengi:** Kiremit turuncusu / mercan kırmızısı (`#D95D39`). Önemli kelimelerin altını el çizimi görünümlü animasyonlu çizgilerle çiz veya yuvarlak içine al.

## 2. Sahne ve Kart Düzeni
- Konuşma metnindeki her yeni fikir, veri veya alıntı için ekrana yuvarlatılmış köşeli (`border-radius: 16px`), hafif gölgeli krem (`#EAE2D3`) bilgi kartları getir.
- Kartlar ekrana yaylı (`spring`) animasyonla alttan veya yandan yumuşakça süzülsün.
- Kavramlar arası bağlantıları göstermek için iki kart arasında ucu okla biten animasyonlu SVG eğrileri çiz.

## 3. Tempo ve Ses
- Konuşmadaki `0.3` saniyeden uzun tüm nefes ve sessizlik boşluklarını kes.
- Her kart girişinde ve çizgi animasyonunda çok kısık (`%15` ses seviyesinde) yumuşak kağıt/tık (`pop`/`whoosh`) ses efektleri ekle.
- Tam ekran tekdüze konuşma yerine her `3-5` saniyede bir ekrandaki görsel kompozisyonu (kart, diyagram, tablo veya büyük tipografi) değiştir.

---

## Proje Uygulama Eşlemesi

| Kural / Öğe | Proje Karşılığı |
| :--- | :--- |
| Renk paleti & token'lar | `src/lib/theme.ts` (`STAGE_THEMES`, `THEME.card`, `THEME.accent`) |
| Playfair Display & Inter fontlar | `src/lib/fonts.ts` (`FONT_SERIF`, `FONT_SANS`) |
| Krem / Lila / Koyu Kahve dokulu zemin | `src/components/Stage.tsx` (`variant="cream" \| "lilac" \| "espresso"`) |
| `#EAE2D3` yaylı bilgi kartları | `src/components/cards/AnimatedCard.tsx`, `CardDeck.tsx` |
| Karşılaştırma / veri tablosu kartı | `src/components/cards/DataTable.tsx`, `src/compositions/TableShowcase.tsx` |
| El çizimi alt çizgi & yuvarlak içine alma | `src/components/svg/AccentUnderline.tsx`, `src/components/svg/AccentCircle.tsx` |
| İki kart arası ucu okla biten SVG eğrileri | `src/components/svg/ConnectorArrow.tsx`, `src/components/svg/SvgDiagram.tsx` |
| `%15` ses seviyesinde `pop`/`whoosh`/`stroke` SFX | `public/sfx/*.wav` + `src/components/audio/SfxCue.tsx` |
| `> 0.3s` nefes ve sessizlik kesme aracı | `scripts/cut-silence.mjs` (`npm run trim:silence`) |
| 3–5 sn'lik görsel kompozisyon ritmi | `src/compositions/MotionShowcase.tsx` + bireysel showcase'ler |
