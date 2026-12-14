# 鲜达校园 · 网页版
# 一个容器跑完：静态文件 + /api（内部就是那套云函数）

FROM node:22-alpine AS base
WORKDIR /app
ENV NODE_ENV=production

# 零依赖，不需要 npm install
COPY package.json ./
COPY index.html ./
COPY vendor ./vendor
COPY src ./src
COPY server ./server

# 数据落在这个卷里（容器重建不丢）
VOLUME ["/app/server/data"]

EXPOSE 5173
ENV PORT=5173
ENV HOST=0.0.0.0

CMD ["node", "server/index.js"]
