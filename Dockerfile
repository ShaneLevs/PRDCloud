FROM node:18-alpine

WORKDIR /app

# 安装依赖
COPY package*.json ./
RUN npm install

# 复制源码并构建
COPY . .
RUN npm run build

# 暴露端口
EXPOSE 3456

# 启动服务（Linux 需用标准方式设置环境变量）
ENV NODE_ENV=production
CMD ["node", "server.js"]