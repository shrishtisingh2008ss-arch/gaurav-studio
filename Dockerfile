FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    python3 \
    python3-pip \
    fonts-dejavu-core \
    ca-certificates \
    && pip3 install --no-cache-dir --break-system-packages edge-tts \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json server.mjs presets.mjs engine.mjs ./
COPY public ./public
COPY assets ./assets

RUN mkdir -p /app/data /app/uploads/voices /app/exports

ENV NODE_ENV=production
ENV PORT=3456
EXPOSE 3456

CMD ["node", "server.mjs"]
