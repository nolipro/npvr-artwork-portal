FROM node:22-bookworm-slim

# ImageMagick handles format conversion, dimensions and thumbnails on Linux
# (macOS uses the built-in sips tool when running natively).
RUN apt-get update \
 && apt-get install -y --no-install-recommends imagemagick ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json server.js ./
COPY lib ./lib
COPY public ./public

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8787 \
    NPVR_CONFIG=/config \
    NPVR_CONTAINER_SHOWS=/config/media/shows \
    PORTAL_DATA_DIR=/data \
    PORTAL_CACHE_DIR=/cache

RUN mkdir -p /data /cache && chown -R node:node /data /cache

EXPOSE 8787
VOLUME ["/config"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8787) + '/api/me').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.js"]
