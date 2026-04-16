import { WebSocketServer, WebSocket } from 'ws';
import { Server } from 'http';

let wss: WebSocketServer | null = null;
const connectedClients = new Set<WebSocket>();

/**
 * 初始化WebSocket服务
 */
export function initWebSocket(server: Server): void {
  wss = new WebSocketServer({ server, path: '/ws/progress' });

  wss.on('connection', (ws: WebSocket) => {
    connectedClients.add(ws);
    console.log('WebSocket客户端已连接，当前连接数:', connectedClients.size);

    ws.on('close', () => {
      connectedClients.delete(ws);
      console.log('WebSocket客户端已断开，当前连接数:', connectedClients.size);
    });

    ws.on('error', (err) => {
      console.error('WebSocket客户端错误:', err.message);
      connectedClients.delete(ws);
    });
  });
}

/**
 * 广播消息给所有连接的客户端
 */
export function broadcast(message: any): void {
  if (!wss) return;

  const data = JSON.stringify({
    ...message,
    timestamp: Date.now(),
  });

  for (const client of connectedClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  }
}

/**
 * 发送进度更新
 */
export function sendProgressUpdate(taskId: string, update: any): void {
  broadcast({
    type: 'progress',
    taskId,
    ...update,
  });
}

/**
 * 发送任务完成通知
 */
export function sendTaskComplete(taskId: string, summary: any): void {
  broadcast({
    type: 'complete',
    taskId,
    summary,
  });
}
