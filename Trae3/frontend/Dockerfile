# 生产镜像：Next.js 15 standalone 输出，运行期 node server.js 监听 3000
# 构建上下文为项目根目录（Trae3/），因此 COPY 路径均带 frontend/ 前缀

FROM node:20-alpine AS deps
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:20-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY frontend/ ./
# 同源部署：留空则前端走相对路径 /api，由 Nginx 反代到后端；本地开发仍由 .env.local 覆盖
ARG NEXT_PUBLIC_API_BASE_URL=""
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL
# 2C2G 机器限制构建期堆内存，避免 next build 峰值打爆内存
ARG NODE_OPTIONS=--max-old-space-size=1024
ENV NODE_OPTIONS=$NODE_OPTIONS
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
EXPOSE 3000
CMD ["node", "server.js"]
