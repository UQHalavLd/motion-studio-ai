# Motion Studio AI — Ücretsiz & Kredi Kartsız Hosting Rehberi

## 1. Hızlı Ücretsiz Link (Şu An Kurulu — 0 TL, Kredi Kartı Yok)
```bash
npm run start:public
```
Bu komut `server/index.mjs` sunucusunu başlatır ve **Cloudflare Quick Tunnel** (`trycloudflare.com`) üzerinden herkesin erişebileceği ücretsiz bir HTTPS linki üretir. Link ayrıca `data/public-url.txt` dosyasına yazılır.

- **Avantajı:** Kredi kartı gerekmez, bilgisayarındaki mevcut `colab` oturumunu doğrudan kullanır.
- **Not:** Bilgisayar açık ve komut çalışırken link aktiftir.

## 2. 7/24 Bulut Hosting (Kredi Kartı Olmadan — Hugging Face Spaces)
1. [huggingface.co](https://huggingface.co) üzerinde ücretsiz hesap aç (kredi kartı gerekmez).
2. **New Space → Docker** seç (`PORT=7860` zaten `Dockerfile` içinde ayarlı).
3. Bu repoyu Space'e pushla (`.env` ve `data/` dosyalarını pushlama!).
4. Space → **Settings → Variables & Secrets** bölümüne `GEMINI_API_KEY` ekle.
5. Colab render'ları için Space içinde bir kez `colab whoami` ile OAuth oturumu bağlanabilir.

## 3. Yerel Kullanım
```bash
npm start
# Tarayıcıdan aç: http://127.0.0.1:4321
```
