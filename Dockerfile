# Stage 1: Build frontend
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ENV NODE_OPTIONS="--max-old-space-size=4096"
RUN npm run build

# Stage 2: Production
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.js ./
COPY routes/ ./routes/
COPY services/ ./services/
COPY --from=build /app/dist ./dist
# 安装 MapleMono CN 等宽字体（服务器端渲染使用）
RUN mkdir -p /usr/share/fonts
COPY --from=build /app/dist/fonts/MapleMono-CN-Regular.ttf /usr/share/fonts/
RUN fc-cache -fv 2>/dev/null || true
ENV NODE_ENV=production
EXPOSE 3456
CMD ["node", "server.js"]
