import { Router, Request, Response } from 'express';

export const progressRouter = Router();

progressRouter.get('/task/:taskId', async (req: Request, res: Response) => {
  const { taskId } = req.params;
  const { getTaskStatus } = await import('../create/routes');
  const taskStatus = getTaskStatus(taskId);

  if (!taskStatus) {
    return res.status(404).json({ success: false, message: '未找到该任务' });
  }

  return res.json({ success: true, data: taskStatus });
});

progressRouter.get('/events', async (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  const heartbeat = setInterval(() => res.write(':heartbeat\n\n'), 15000);
  _req.on('close', () => clearInterval(heartbeat));
});
