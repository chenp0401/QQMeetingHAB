import { Router, Request, Response } from 'express';
import { getClient } from '../../services/tencentMeetingClient';
import { sendProgressUpdate, sendTaskComplete } from '../../services/websocket';
import { withRetry } from '../../utils/retryHandler';

export const createRouter = Router();

/**
 * 腾讯会议部门与人员自动创建模块
 * 按部门层级从上到下依次创建，然后创建人员
 */

// 任务进度状态存储
interface CreateTaskStatus {
  id: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  totalDepartments: number;
  totalUsers: number;
  departments: {
    name: string;
    path: string;
    status: 'pending' | 'creating' | 'created' | 'failed';
    meetingDeptId?: string;
    errMsg?: string;
  }[];
  users: {
    name: string;
    mobile: string;
    departmentPath: string;
    status: 'pending' | 'creating' | 'created' | 'failed';
    meetingUserId?: string;
    errMsg?: string;
  }[];
  summary?: {
    successCount: number;
    failCount: number;
    skipCount: number;
    failDetails: { name: string; reason: string }[];
  };
}

const taskStatusStore = new Map<string, CreateTaskStatus>();

/**
 * POST /api/create/start
 * 开始创建部门和人员
 */
createRouter.post('/start', async (req: Request, res: Response) => {
  const { departments, users } = req.body;

  if (!departments || !users) {
    return res.status(400).json({
      success: false,
      message: '缺少必要参数：departments 和 users',
    });
  }

  // 初始化任务状态
  const taskId = `task_${Date.now()}`;
  const taskStatus: CreateTaskStatus = {
    id: taskId,
    status: 'running',
    totalDepartments: departments.length,
    totalUsers: users.length,
    departments: departments.map((dept: any) => ({
      name: dept.name,
      path: dept.path,
      status: 'pending',
    })),
    users: users.map((user: any) => ({
      name: user.name,
      mobile: user.mobile,
      departmentPath: user.departmentPath,
      status: 'pending',
    })),
  };

  taskStatusStore.set(taskId, taskStatus);

  // 异步执行创建流程
  executeCreateTask(taskId);

  return res.json({
    success: true,
    data: { taskId },
  });
});

/**
 * 执行创建任务（异步）
 * 按部门层级从上到下依次创建部门，然后创建人员
 */
async function executeCreateTask(taskId: string): Promise<void> {
  const taskStatus = taskStatusStore.get(taskId);
  if (!taskStatus) return;

  const client = getClient();
  const deptIdMap = new Map<string, string>(); // 部门路径 → 腾讯会议部门ID

  try {
    // 1. 按层级排序部门（先创建父部门）
    const sortedDepts = [...taskStatus.departments].sort(
      (a, b) => a.path.split('/').length - b.path.split('/').length
    );

    // 2. 依次创建部门（带重试机制和WebSocket广播）
    for (const dept of sortedDepts) {
      dept.status = 'creating';
      taskStatusStore.set(taskId, taskStatus);
      sendProgressUpdate(taskId, { type: 'department', name: dept.name, status: 'creating' });

      const parentDeptId = dept.path.includes('/')
        ? deptIdMap.get(dept.path.substring(0, dept.path.lastIndexOf('/')))
        : '1'; // 根部门

      try {
        const result = await withRetry(
          () => client.createDepartment({ name: dept.name, parentId: parentDeptId }),
          { maxRetries: 3, baseDelay: 1000, factor: 2 }
        );

        if (result.deptId) {
          dept.status = 'created';
          dept.meetingDeptId = result.deptId;
          deptIdMap.set(dept.path, result.deptId);
        } else {
          dept.status = 'failed';
          dept.errMsg = result.errMsg || '创建失败';
        }
      } catch (error: any) {
        dept.status = 'failed';
        dept.errMsg = error.message || '创建失败（重试耗尽）';
      }

      taskStatusStore.set(taskId, taskStatus);
      sendProgressUpdate(taskId, { type: 'department', name: dept.name, status: dept.status });
    }

    // 3. 依次创建人员（带重试机制和WebSocket广播）
    for (const user of taskStatus.users) {
      user.status = 'creating';
      taskStatusStore.set(taskId, taskStatus);
      sendProgressUpdate(taskId, { type: 'user', name: user.name, status: 'creating' });

      const deptId = deptIdMap.get(user.departmentPath);

      if (!deptId) {
        user.status = 'failed';
        user.errMsg = '未找到对应部门ID';
        taskStatusStore.set(taskId, taskStatus);
        sendProgressUpdate(taskId, { type: 'user', name: user.name, status: 'failed', errMsg: user.errMsg });
        continue;
      }

      try {
        const result = await withRetry(
          () => client.createUser({ name: user.name, mobile: user.mobile, deptId: deptId }),
          { maxRetries: 3, baseDelay: 1000, factor: 2 }
        );

        if (result.userId) {
          user.status = 'created';
          user.meetingUserId = result.userId;
        } else {
          user.status = 'failed';
          user.errMsg = result.errMsg || '创建失败';
        }
      } catch (error: any) {
        user.status = 'failed';
        user.errMsg = error.message || '创建失败（重试耗尽）';
      }

      taskStatusStore.set(taskId, taskStatus);
      sendProgressUpdate(taskId, { type: 'user', name: user.name, status: user.status });
    }

    // 4. 生成汇总报告
    const successDepts = taskStatus.departments.filter((d) => d.status === 'created');
    const failedDepts = taskStatus.departments.filter((d) => d.status === 'failed');
    const successUsers = taskStatus.users.filter((u) => u.status === 'created');
    const failedUsers = taskStatus.users.filter((u) => u.status === 'failed');

    taskStatus.status = 'completed';
    taskStatus.summary = {
      successCount: successDepts.length + successUsers.length,
      failCount: failedDepts.length + failedUsers.length,
      skipCount: 0,
      failDetails: [
        ...failedDepts.map((d) => ({ name: d.name, reason: d.errMsg || '未知错误' })),
        ...failedUsers.map((u) => ({ name: u.name, reason: u.errMsg || '未知错误' })),
      ],
    };
  } catch (error: any) {
    taskStatus.status = 'failed';
    taskStatus.summary = {
      successCount: 0,
      failCount: taskStatus.departments.length + taskStatus.users.length,
      skipCount: 0,
      failDetails: [{ name: '系统错误', reason: error.message }],
    };
  }

  taskStatusStore.set(taskId, taskStatus);

  // 广播任务完成通知
  sendTaskComplete(taskId, taskStatus.summary);
}

/**
 * GET /api/create/status/:taskId
 * 查询创建任务进度
 */
createRouter.get('/status/:taskId', async (req: Request, res: Response) => {
  const { taskId } = req.params;
  const taskStatus = taskStatusStore.get(taskId);

  if (!taskStatus) {
    return res.status(404).json({
      success: false,
      message: '未找到该任务',
    });
  }

  return res.json({
    success: true,
    data: taskStatus,
  });
});

/**
 * POST /api/create/retry/:taskId
 * 重试失败项
 */
createRouter.post('/retry/:taskId', async (req: Request, res: Response) => {
  const { taskId } = req.params;
  const taskStatus = taskStatusStore.get(taskId);

  if (!taskStatus) {
    return res.status(404).json({
      success: false,
      message: '未找到该任务',
    });
  }

  // 重置失败项状态为pending
  taskStatus.departments.forEach((dept) => {
    if (dept.status === 'failed') dept.status = 'pending';
  });
  taskStatus.users.forEach((user) => {
    if (user.status === 'failed') user.status = 'pending';
  });

  taskStatus.status = 'running';
  taskStatus.summary = undefined;
  taskStatusStore.set(taskId, taskStatus);

  // 异步重试
  executeCreateTask(taskId);

  return res.json({
    success: true,
    message: '正在重试失败项',
  });
});

/**
 * 获取任务状态（供其他模块调用）
 */
export function getTaskStatus(taskId: string): CreateTaskStatus | undefined {
  return taskStatusStore.get(taskId);
}
