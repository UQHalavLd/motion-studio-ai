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

**An AI-directed, multi-project Motion Graphics studio built on Remotion and Google Colab.**  
*Upload assets or `.rar/.zip` archives, provide a reference video, and describe the concept — Gemini and Evren LLM generate a paced storyboard while Google Colab renders a fast preview followed by a Full HD master.*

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

## ✨ Key Features

| Module | Description |
| :--- | :--- |
| **🗂 Multi-Project Studio** | Searchable project sidebar, visual asset thumbnail grid, color-coded storyboard filmstrip, inline scene editor, and a live SSE render console. |
| **📦 RAR & ZIP Auto-Extraction** | Upload `.rar` (RAR4/RAR5 via `node-unrar-js` WASM) or `.zip` archives; supported images, audio, video, and text files are safely extracted into the project while executables and OS metadata are skipped. |
| **🎞 Reference Video Style Cloning** | Paste a YouTube / Shorts URL or upload a local video. `yt-dlp` and `ffmpeg` extract key frames, and **Gemini Vision** (with Evren LLM fallback) analyzes pacing, hook style, visual density, and structure to guide storyboard generation. |
| **🧠 Dual AI Engine with Fallback** | Calls **Gemini** (`gemini-3-flash-preview` → `gemini-flash-lite-latest`) first and automatically falls back to OpenAI-compatible **Evren LLM** (`qwen3.8-flash-next`, `deepseek-v4.1-flash`, `auto`, `gemma-4-26b-moe`) on errors or rate limits. |
| **⚡ Two-Stage Rendering** | Produces a fast, low-scale `preview.mp4` for review and prompt-based revisions first; once approved, renders the Full HD `final.mp4` on **Google Colab** (T4 GPU with automatic CPU fallback) and shuts down the VM afterward. |
| **🎙 Silence Trimming & Whisper** | Strips silence gaps longer than `0.3s` via `ffmpeg` and optionally transcribes uploaded audio/video using Colab `faster-whisper` (`large-v3-turbo`). |

---

## 🏗 Architecture

```mermaid
flowchart LR
    A["Web Studio UI"] --> B["Files / RAR / ZIP Upload"]
    A --> C["Reference Video (YouTube / Local)"]
    A --> D["Prompt & Template Selection"]

    B --> E["server/archive.mjs & media.mjs"]
    C --> F["server/reference.mjs (yt-dlp + ffmpeg)"]
    F --> G["Gemini Vision / Evren LLM Style Analysis"]

    E --> H["server/gemini.mjs (Storyboard Engine)"]
    G --> H
    D --> H

    H --> I["scenes.json (Remotion Timeline)"]
    I --> J["Stage 1: Fast Preview (preview.mp4)"]
    J -->|Revise| H
    J -->|Approve| K["Stage 2: Google Colab Full HD (final.mp4)"]
```

---

## 🎨 Built-In Templates

| Template | Aspect Ratio | Ideal Use Case |
| :--- | :---: | :--- |
| **Editorial Motion Graphics** | `16:9` | YouTube explainers with warm cream, lilac, and espresso stages, spring cards, animated SVG arrows, and tables |
| **Viral Shorts / Reels** | `9:16` | Fast-paced vertical videos featuring bold serif hooks, vertical card stacks, and hand-drawn accent circles |
| **Data & Comparison** | `16:9` | KPI metric cards and comparison tables with highlighted columns |
| **Diagram & Flow Explainer** | `16:9` | Step-by-step processes connected by animated arrow-tipped SVG curves |
| **Kinetic Typography & Promo** | `16:9` | Product launches and intros with editorial Playfair Display headlines and animated underlines |

---

## 🚀 Quick Start

### 1. Local Setup
```bash
git clone https://github.com/UQHalavLd/motion-studio-ai.git
cd motion-studio-ai
npm install
cp .env.example .env
# Fill in your API keys inside .env
npm start
```
Open `http://127.0.0.1:4321` in a browser.

### 2. Free Public HTTPS Tunnel (Cloudflare Quick Tunnel)
```bash
npm run start:public
```
Launches the local server and exposes it over a temporary `https://*.trycloudflare.com` URL without requiring a credit card or account.

### 3. Free Cloud Deployment
- **Render.com:** Click **Deploy to Render** above. `render.yaml` and `Dockerfile` are preconfigured — set `GEMINI_API_KEY` and `EVREN_LLM_API_KEYS` in the environment variables prompt.
- **Hugging Face Spaces:** Create a new **Docker** Space pointing to this repository (`app_port: 7860` is configured in the frontmatter above) and add API keys under *Settings → Secrets*.

---

## 🔐 Environment Variables

See [`.env.example`](./.env.example) for a clean template:

| Variable | Required | Description |
| :--- | :---: | :--- |
| `GEMINI_API_KEY` | Recommended | Primary API key for storyboard generation and reference video vision analysis |
| `EVREN_LLM_BASE_URL` | Optional | OpenAI-compatible fallback base URL (default: `https://evren-llmapi.ssyz.org.tr/v1`) |
| `EVREN_LLM_API_KEYS` | Optional | One or more fallback keys separated by commas with no spaces (`key1,key2`) |
| `PORT` | Optional | Server port (`4321` locally, `7860` on Docker / HF Spaces, `10000` on Render) |
| `HOST` | Optional | Bind address (default: `0.0.0.0`) |

> **Security:** `.env` and `data/` are excluded via `.gitignore`. Never commit live API keys or uploaded media files.

---

## 📁 Project Structure

```text
motion-studio-ai/
├── server/
│   ├── index.mjs          # HTTP + SSE API and HTTP Range video streaming server
│   ├── gemini.mjs         # Gemini → Evren LLM fallback storyboard planner
│   ├── reference.mjs      # YouTube / local reference video keyframe & style analyzer
│   ├── archive.mjs        # Safe RAR (WASM) & ZIP automatic asset extractor
│   ├── colab-runner.mjs   # Google Colab CLI & local Remotion render orchestrator
│   ├── media.mjs          # FFmpeg >0.3s silence trimmer & duration inspector
│   ├── templates.mjs      # 5 built-in 16:9 / 9:16 motion graphics templates
│   └── env.mjs            # .env and runtime settings loader
├── src/
│   ├── compositions/      # StudioComposition and showcase compositions
│   ├── components/        # Stage, AnimatedCard, DataTable, SvgDiagram, KineticText, SfxCue
│   └── lib/               # Theme tokens, Playfair Display & Inter fonts, spring presets
├── scripts/
│   ├── colab_render_studio.py
│   ├── colab_transcribe.py
│   └── start-public.mjs   # Cloudflare Quick Tunnel launcher
├── web/
│   └── index.html         # 3-tab Pro Studio web interface
├── public/sfx/            # Subtle 15%-volume pop / whoosh / pen-stroke audio cues
├── Dockerfile             # Node 22 + FFmpeg + yt-dlp + Python 3.12 google-colab-cli
└── render.yaml            # One-click Render.com deployment blueprint
```

---

## 📄 License

Released under the [MIT License](./LICENSE).
