---
title: Motion Studio AI
emoji: 🎬
colorFrom: red
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
---

# Motion Studio AI

Çoklu proje destekli, **Gemini + Evren LLM yedekli**, **Remotion** tabanlı ve **Google Colab** üzerinden render alabilen yapay zeka destekli Motion Graphics stüdyosu.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/UQHalavLd/motion-studio-ai)

## Özellikler
- **Çoklu Proje Yönetimi** ve modern stüdyo arayüzü
- **RAR & ZIP Asset Yükleme:** `.rar` (RAR4/RAR5) veya `.zip` yüklediğinde içindeki görsel, ses, video ve metinleri otomatik çıkartır
- **Örnek Video (Stil Klonlama):** YouTube linki veya yerel video yükle → `ffmpeg` ile 6 ana kare çıkarır → Gemini Vision ile tempo/kanca/akış analiz edip ona benzer video planlar
- **Çift AI Motoru:** Önce Gemini (`gemini-3-flash-preview`), hata/limit durumunda otomatik **Evren LLM** yedeği
- **Önce Örnek, Sonra Tam Video Colab Render:** Hızlı `preview.mp4` izle, revize et, onaylayınca Full HD `final.mp4` indir
- **5 Hazır Şablon:** 16:9 Editorial, 9:16 Shorts/Reels, Veri & Karşılaştırma, Akış & Diyagram, Kinetik Tipografi

## Ücretsiz & Kredi Kartsız Hosting
1. **Anında Yerel + Cloudflare Quick Tunnel:**
   ```bash
   npm run start:public
   ```
2. **7/24 Render.com Free Tier:** Yukarıdaki **Deploy to Render** butonuna tıkla, `GEMINI_API_KEY` ve `EVREN_LLM_API_KEYS` ortam değişkenlerini ekle.
3. **7/24 Hugging Face Spaces (Docker):** Bu repoyu yeni bir Docker Space'e bağla (`app_port: 7860` hazır), Secrets kısmına `GEMINI_API_KEY` ve `EVREN_LLM_API_KEYS` ekle.
