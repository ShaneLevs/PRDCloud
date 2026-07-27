# Stage 1: Build frontend
FROM node:20-alpine AS build
WORKDIR /app
# npm 使用国内镜像源（registry.npmjs.org 在国内不稳定）
RUN npm config set registry https://registry.npmmirror.com
COPY package*.json ./
RUN npm ci
COPY . .
ENV NODE_OPTIONS="--max-old-space-size=4096"
RUN npm run build

# Stage 2: Production
FROM node:20-alpine
WORKDIR /app
RUN npm config set registry https://registry.npmmirror.com
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.js ./
COPY routes/ ./routes/
COPY services/ ./services/
COPY --from=build /app/dist ./dist
ENV NODE_ENV=production
EXPOSE 3456
CMD ["node", "server.js"]
