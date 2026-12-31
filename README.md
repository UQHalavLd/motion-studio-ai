---
title: Motion Studio AI
emoji: 🎬
colorFrom: red
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
---

<div align="center">

# 🎬 Motion Studio AI

**Çoklu proje destekli, yapay zeka yönlendirmeli Motion Graphics üretim stüdyosu**  
*Prompt'unu yaz, dosyalarını veya `.rar/.zip` paketini bırak, örnek videoyu göster — Gemini & Evren LLM senaryoyu kursun, Google Colab önce hızlı önizleme sonra Full HD final videoyu render alsın.*

[![Node.js 22](https://img.shields.io/badge/Node.js-22+-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Remotion 4](https://img.shields.io/badge/Remotion-4.0-0B84F3?style=for-the-badge&logo=react&logoColor=white)](https://www.remotion.dev/)
[![Gemini API](https://img.shields.io/badge/Gemini-3_Flash_Preview-8E75B2?style=for-the-badge&logo=google&logoColor=white)](https://ai.google.dev/)
[![Evren LLM](https://img.shields.io/badge/Evren_LLM-Fallback-D95D39?style=for-the-badge)](https://evren-llmapi.ssyz.org.tr/v1)
[![Google Colab](https://img.shields.io/badge/Google_Colab-Render_Engine-F9AB00?style=for-the-badge&logo=googlecolab&logoColor=white)](https://colab.research.google.com/)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![MIT License](https://img.shields.io/badge/License-MIT-4D735E?style=for-the-badge)](./LICENSE)

<br />

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/UQHalavLd/motion-studio-ai)

</div>

---

## ✨ Öne Çıkan Özellikler

| Modül | Açıklama |
| :--- | :--- |
| **🗂 Çoklu Proje Stüdyosu** | Arama destekli proje listesi, görsel asset önizleme ızgarası (`thumbnail`), renk kodlu storyboard filmşeridi ve canlı konsol. |
| **📦 RAR & ZIP Otomatik Çıkartma** | `.rar` (RAR4/RAR5, `node-unrar-js` WASM) veya `.zip` yükle; görsel, ses, video ve metin assetleri güvenle çıkartılıp projeye eklenir. |
| **🎞 Örnek Video (Stil Klonlama)** | YouTube / Shorts linki veya yerel video ekle → `yt-dlp` + `ffmpeg` 6 ana kare çıkarır → **Gemini Vision** tempo, kanca ve sahne akışını analiz edip senaryoya uygular. |
| **🧠 Çift AI Motoru (Auto-Fallback)** | Öncelikli olarak **Gemini** (`gemini-3-flash-preview` → `gemini-flash-lite-latest`), hata/limit durumunda otomatik **Evren LLM** (`qwen3.8-flash-next`, `deepseek-v4.1-flash`, `auto`, `gemma-4-26b-moe`) devreye girer. |
| **⚡ 2 Aşamalı Render (Örnek → Final)** | Önce hızlı `preview.mp4` üretilir, revizyon notunla güncellenir; onaylayınca **Google Colab** (T4 GPU / otomatik CPU düşüşlü) Full HD `final.mp4` çıktısı alır. |
| **🎙 Sessizlik Kesimi & Whisper** | Yüklenen ses/videodaki `>0.3s` boşlukları `ffmpeg` ile temizler, isteğe bağlı Colab `faster-whisper` (`large-v3-turbo`) ile yazıya döker. |

---

## 🏗 Sistem Mimarisi

```mermaid
flowchart LR
    A["Kullanıcı (Web Studio)"] --> B["Dosya / RAR / ZIP Yükle"]
    A --> C["Örnek Video (YouTube / Yerel)"]
    A --> D["Prompt & Şablon Seçimi"]

    B --> E["server/archive.mjs & media.mjs"]
    C --> F["server/reference.mjs (yt-dlp + ffmpeg)"]
    F --> G["Gemini Vision / Evren LLM Stil Analizi"]

    E --> H["server/gemini.mjs (Storyboard Motoru)"]
    G --> H
    D --> H

    H --> I["scenes.json (Remotion Timeline)"]
    I --> J["Aşama 1: Hızlı Örnek (preview.mp4)"]
    J -->|Revizyon| H
    J -->|Onay| K["Aşama 2: Google Colab Full HD (final.mp4)"]
```

---

## 🎨 Hazır Şablonlar

| Şablon | Format | Kullanım Alanı |
| :--- | :---: | :--- |
| **Editorial Motion Graphics** | `16:9` | YouTube anlatım videoları — krem/lila/espresso zeminler, yaylı kartlar, oklu SVG eğrileri ve tablolar |
| **Viral Shorts / Reels** | `9:16` | Dikey kısa videolar — hızlı `3s` tempo, büyük Playfair Display kancalar, dikey kart yığını |
| **Veri & Karşılaştırma** | `16:9` | KPI metrik kartları, öne çıkarılmış sütunlu karşılaştırma tabloları |
| **Akış & Diyagram Anlatımı** | `16:9` | Adım adım süreçleri oklu SVG düğüm/bağlantı diyagramlarıyla anlatım |
| **Kinetik Tipografi & Tanıtım** | `16:9` | El çizimi mercan (`#D95D39`) alt çizgi/yuvarlak vurgulu ürün lansmanı ve intro videoları |

---

## 🚀 Hızlı Başlangıç

### 1. Yerel Kurulum
```bash
git clone https://github.com/UQHalavLd/motion-studio-ai.git
cd motion-studio-ai
npm install
cp .env.example .env
# .env içine API anahtarlarını ekle
npm start
```
Tarayıcıdan aç: `http://127.0.0.1:4321`

### 2. Ücretsiz Public Link (Cloudflare Quick Tunnel)
```bash
npm run start:public
```
Kredi kartı veya hesap gerektirmeden anında `https://*.trycloudflare.com` HTTPS bağlantısı oluşturur.

### 3. 7/24 Bulut Hosting (0 TL, Kredi Kartsız)
- **Render.com:** Yukarıdaki **Deploy to Render** butonuna tıkla; `render.yaml` ve `Dockerfile` otomatik algılanır. Ortam değişkenlerine `GEMINI_API_KEY` ve `EVREN_LLM_API_KEYS` eklemen yeterli.
- **Hugging Face Spaces:** Yeni bir **Docker** Space oluşturup bu repoyu bağla (`app_port: 7860` hazırdır) ve anahtarlarını *Settings → Secrets* bölümüne ekle.

---

## 🔐 Ortam Değişkenleri

Tüm ayarları [`.env.example`](./.env.example) dosyasında görebilirsin:

| Değişken | Zorunlu mu? | Açıklama |
| :--- | :---: | :--- |
| `GEMINI_API_KEY` | Önerilen | Öncelikli AI storyboard ve referans video (Vision) analiz anahtarı |
| `EVREN_LLM_BASE_URL` | Opsiyonel | Varsayılan: `https://evren-llmapi.ssyz.org.tr/v1` |
| `EVREN_LLM_API_KEYS` | Opsiyonel | Yedek anahtarlar — birden fazla anahtarı **boşluksuz virgülle** ayır (`key1,key2`) |
| `PORT` | Opsiyonel | Yerelde `4321`, Docker/HF Spaces'te `7860`, Render'da `10000` |
| `HOST` | Opsiyonel | Varsayılan: `0.0.0.0` |

> **Güvenlik:** `.env` ve `data/` klasörleri `.gitignore` ile korunur; API anahtarlarını asla repoya ekleme.

---

## 📁 Proje Yapısı

```text
motion-studio-ai/
├── server/
│   ├── index.mjs          # HTTP + SSE API ve HTTP Range video streaming sunucusu
│   ├── gemini.mjs         # Gemini → Evren LLM yedekli storyboard planlayıcı
│   ├── reference.mjs      # YouTube / yerel örnek video kare çıkarıcı & stil analizi
│   ├── archive.mjs        # RAR (WASM) & ZIP güvenli otomatik arşiv çıkartıcı
│   ├── colab-runner.mjs   # Google Colab CLI & yerel Remotion render yöneticisi
│   ├── media.mjs          # FFmpeg >0.3s sessizlik kesici & süre analizörü
│   ├── templates.mjs      # 5 hazır 16:9 / 9:16 video şablonu
│   └── env.mjs            # .env ve runtime ayar yükleyici
├── src/
│   ├── compositions/      # StudioComposition ve showcase kompozisyonları
│   ├── components/        # Stage, AnimatedCard, DataTable, SvgDiagram, KineticText, SfxCue
│   └── lib/               # Tema token'ları, Playfair Display & Inter fontlar, spring motion
├── scripts/
│   ├── colab_render_studio.py
│   ├── colab_transcribe.py
│   └── start-public.mjs   # Cloudflare Quick Tunnel başlatıcı
├── web/
│   └── index.html         # Pro Studio 3 sekmeli web arayüzü
├── public/sfx/            # Yumuşak %15 ses seviyesinde pop / whoosh / pen-stroke efektleri
├── Dockerfile             # Node 22 + FFmpeg + yt-dlp + Python 3.12 google-colab-cli
└── render.yaml            # Render.com tek tık deploy tanımı
```

---

## 📄 Lisans

Bu proje [MIT Lisansı](./LICENSE) altında lisanslanmıştır.
