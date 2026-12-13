FROM node:22-bookworm-slim AS backend-base

WORKDIR /app/back-end

COPY back-end/package.json back-end/package-lock.json ./


FROM backend-base AS test

RUN npm ci --no-audit --no-fund

COPY back-end/src ./src
COPY back-end/characters ./characters
COPY back-end/scripts ./scripts
COPY back-end/test ./test

COPY front-end/src/content/story /app/front-end/src/content/story

CMD ["npm", "run", "coverage"]


FROM backend-base AS api

ENV NODE_ENV=production
ENV PORT=8000

RUN npm ci --omit=dev --no-audit --no-fund

COPY back-end/src ./src
COPY back-end/characters ./characters
COPY back-end/scripts ./scripts

USER node

EXPOSE 8000

CMD ["node", "src/server.js"]


FROM node:22-bookworm-slim AS frontend-build

WORKDIR /app/front-end

COPY front-end/package.json ./

RUN npm install --no-audit --no-fund

COPY front-end/index.html ./
COPY front-end/vite.config.js ./
COPY front-end/public ./public
COPY front-end/src ./src

ENV VITE_API_BASE_URL=/api
ENV VITE_ENABLE_MOCKS=false

RUN npm run build


FROM caddy:2-alpine AS web

COPY Caddyfile /etc/caddy/Caddyfile

COPY --from=frontend-build /app/front-end/dist /srv

ARG APP_REVISION=local

RUN printf '%s\n' "$APP_REVISION" > /srv/version.txt

EXPOSE 80 443

CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
