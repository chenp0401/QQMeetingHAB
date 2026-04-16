import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { authRouter } from './modules/auth/routes';
import { uploadRouter } from './modules/upload/routes';
import { mappingRouter } from './modules/mapping/routes';
import { convertRouter } from './modules/convert/routes';
import { createRouter } from './modules/create/routes';
import { syncRouter } from './modules/sync/routes';
import { progressRouter } from './modules/progress/routes';
import { errorHandler } from './utils/errorHandler';
import { initWebSocket } from './services/websocket';

// 加载环境变量
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 静态文件服务（前端构建产物）
app.use(express.static(path.join(__dirname, '../../frontend/dist')));

// API路由
app.use('/api/auth', authRouter);
app.use('/api/upload', uploadRouter);
app.use('/api/mapping', mappingRouter);
app.use('/api/convert', convertRouter);
app.use('/api/create', createRouter);
app.use('/api/sync', syncRouter);
app.use('/api/progress', progressRouter);

// 健康检查
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 错误处理中间件
app.use(errorHandler);

// 启动服务器
const server = app.listen(PORT, () => {
  console.log(`🚀 服务器已启动: http://localhost:${PORT}`);
  console.log(`📡 API地址: http://localhost:${PORT}/api`);
});

// 初始化WebSocket
initWebSocket(server);

export default app;
