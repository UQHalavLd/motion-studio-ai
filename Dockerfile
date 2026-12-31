FROM node:22-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 python3-pip ffmpeg curl ca-certificates \
    libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 \
    libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 \
    libgbm1 libpango-1.0-0 libcairo2 libasound2 \
 && ln -sf /usr/bin/python3 /usr/bin/python \
 && rm -rf /var/lib/apt/lists/*

ENV PATH="/root/.local/bin:${PATH}"

RUN pip3 install --no-cache-dir --break-system-packages yt-dlp uv \
 && uv tool install --python 3.12 google-colab-cli \
 && colab --help > /dev/null \
 && python -m yt_dlp --version

WORKDIR /app
COPY package*.json ./
RUN npm install --no-audit --no-fund

COPY . .

ENV PORT=7860
ENV HOST=0.0.0.0
EXPOSE 7860

CMD ["node", "server/index.mjs"]
