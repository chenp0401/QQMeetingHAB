# ===== 后端构建阶段 =====
FROM node:20-alpine AS backend-build
WORKDIR /app/packages/backend
COPY packages/backend/package.json ./
RUN npm install
COPY packages/backend/ ./
RUN npm run build

# ===== 前端构建阶段 =====
FROM node:20-alpine AS frontend-build
WORKDIR /app/packages/frontend
COPY packages/frontend/package.json ./
RUN npm install
COPY packages/frontend/ ./
RUN npm run build

# ===== 生产运行阶段 =====
FROM node:20-alpine AS production
WORKDIR /app

# 复制后端构建产物和依赖
COPY --from=backend-build /app/packages/backend/dist ./packages/backend/dist
COPY --from=backend-build /app/packages/backend/node_modules ./packages/backend/node_modules
COPY --from=backend-build /app/packages/backend/package.json ./packages/backend/

# 复制前端构建产物
COPY --from=frontend-build /app/packages/frontend/dist ./packages/frontend/dist

# 环境变量
ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["node", "packages/backend/dist/index.js"]
