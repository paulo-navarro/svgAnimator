FROM node:26-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./

FROM base AS dev
RUN npm ci
CMD ["npx", "vite"]

FROM base AS builder
RUN npm ci
COPY tsconfig.json vite.config.ts index.html ./
COPY src ./src
RUN npm run build

FROM nginx:1.31-alpine AS prod
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80

# Tem que ser a mesma versão do @playwright/test do package.json.
FROM mcr.microsoft.com/playwright:v1.63.0-noble AS e2e
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json playwright.config.ts ./
COPY e2e ./e2e
CMD ["npx", "playwright", "test"]
