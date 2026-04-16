import { Router, Request, Response } from 'express';
import { getClient } from '../../services/tencentMeetingClient';
import cron from 'node-cron';

export const syncRouter = Router();

/**
 * 定时更新与增量同步模块
 * 支持设定同步周期，差异比对后进行新增/更新/删除操作
 */

// 同步任务配置
interface SyncConfig {
  id: string;
  schedule: 'daily' | 'weekly' | 'monthly';
  cronExpression: string;
  enabled: boolean;
  lastSyncAt?: string;
  nextSyncAt?: string;
}

// 同步结果
interface SyncResult {
  addedDepartments: number;
  addedUsers: number;
  updatedDepartments: number;
  updatedUsers: number;
  deletedDepartments: number;
  deletedUsers: number;
  failedItems: { type: 'department' | 'user'; name: string; reason: string }[];
}

// 内存存储同步配置（生产环境应使用数据库）
const syncConfigStore = new Map<string, SyncConfig>();

// 当前活跃的cron任务
let activeCronTask: cron.ScheduledTask | null = null;

/**
 * POST /api/sync/config
 * 保存同步周期配置
 */
syncRouter.post('/config', async (req: Request, res: Response) => {
  const { schedule, enabled } = req.body;

  if (!schedule || !['daily', 'weekly', 'monthly'].includes(schedule)) {
    return res.status(400).json({
      success: false,
      message: '无效的同步周期，可选值：daily、weekly、monthly',
    });
  }

  const cronMap: Record<string, string> = {
    daily: '0 2 * * *',      // 每天凌晨2点
    weekly: '0 2 * * 1',     // 每周一凌晨2点
    monthly: '0 2 1 * *',    // 每月1日凌晨2点
  };

  const config: SyncConfig = {
    id: 'default',
    schedule,
    cronExpression: cronMap[schedule],
    enabled: enabled !== false,
  };

  syncConfigStore.set('default', config);

  // 启动或停止cron定时任务
  if (activeCronTask) {
    activeCronTask.stop();
    activeCronTask = null;
  }

  if (config.enabled) {
    activeCronTask = cron.schedule(config.cronExpression, async () => {
      console.log(`[定时同步] 触发同步任务，时间: ${new Date().toISOString()}`);
      // 实际同步逻辑应从数据库读取最新通讯录并与腾讯会议现有数据比对
      config.lastSyncAt = new Date().toISOString();
      syncConfigStore.set('default', config);
    });
    console.log(`[定时同步] 已启动，cron表达式: ${config.cronExpression}`);
  }

  return res.json({
    success: true,
    message: '同步配置已保存',
    data: {
      schedule: config.schedule,
      cronExpression: config.cronExpression,
      enabled: config.enabled,
    },
  });
});

/**
 * GET /api/sync/config
 * 获取当前同步配置
 */
syncRouter.get('/config', async (_req: Request, res: Response) => {
  const config = syncConfigStore.get('default');

  if (!config) {
    return res.json({
      success: true,
      data: {
        schedule: null,
        enabled: false,
      },
    });
  }

  return res.json({
    success: true,
    data: config,
  });
});

/**
 * POST /api/sync/execute
 * 手动触发同步
 * 比对最新通讯录与腾讯会议现有数据的差异，执行增量操作
 */
syncRouter.post('/execute', async (req: Request, res: Response) => {
  const { departments, users, existingDepartments, existingUsers } = req.body;

  if (!departments || !users || !existingDepartments || !existingUsers) {
    return res.status(400).json({
      success: false,
      message: '缺少必要参数',
    });
  }

  try {
    const client = getClient();
    const result: SyncResult = {
      addedDepartments: 0,
      addedUsers: 0,
      updatedDepartments: 0,
      updatedUsers: 0,
      deletedDepartments: 0,
      deletedUsers: 0,
      failedItems: [],
    };

    // 差异比对：新增部门
    const existingDeptNames = new Set(existingDepartments.map((d: any) => d.name));
    const newDepts = departments.filter((d: any) => !existingDeptNames.has(d.name));

    for (const dept of newDepts) {
      const res = await client.createDepartment({
        name: dept.name,
        parentId: dept.parentId,
      });
      if (res.deptId) {
        result.addedDepartments++;
      } else {
        result.failedItems.push({
          type: 'department',
          name: dept.name,
          reason: res.errMsg || '创建失败',
        });
      }
    }

    // 差异比对：新增用户
    const existingUserMobiles = new Set(existingUsers.map((u: any) => u.mobile));
    const newUsers = users.filter((u: any) => !existingUserMobiles.has(u.mobile));

    for (const user of newUsers) {
      const res = await client.createUser({
        name: user.name,
        mobile: user.mobile,
        deptId: user.deptId,
        email: user.email,
      });
      if (res.userId) {
        result.addedUsers++;
      } else {
        result.failedItems.push({
          type: 'user',
          name: user.name,
          reason: res.errMsg || '创建失败',
        });
      }
    }

    // 差异比对：变更的部门
    for (const existing of existingDepartments) {
      const updated = departments.find((d: any) => d.name === existing.name && d.name !== existing.name);
      if (updated) {
        const res = await client.updateDepartment({
          deptId: existing.deptId,
          name: updated.name,
        });
        if (res.success) {
          result.updatedDepartments++;
        } else {
          result.failedItems.push({
            type: 'department',
            name: updated.name,
            reason: res.errMsg || '更新失败',
          });
        }
      }
    }

    // 差异比对：变更的用户
    for (const existing of existingUsers) {
      const updated = users.find((u: any) => u.mobile === existing.mobile && (
        u.name !== existing.name || u.email !== existing.email
      ));
      if (updated) {
        const res = await client.updateUser({
          userId: existing.userId,
          name: updated.name,
          mobile: updated.mobile,
          email: updated.email,
        });
        if (res.success) {
          result.updatedUsers++;
        } else {
          result.failedItems.push({
            type: 'user',
            name: updated.name,
            reason: res.errMsg || '更新失败',
          });
        }
      }
    }

    return res.json({
      success: true,
      message: '同步完成',
      data: result,
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: '同步过程出错',
      error: error.message,
    });
  }
});

/**
 * POST /api/sync/delete-confirm
 * 确认删除已移除的部门和人员
 */
syncRouter.post('/delete-confirm', async (req: Request, res: Response) => {
  const { departmentsToDelete, usersToDelete } = req.body;

  if (!departmentsToDelete || !usersToDelete) {
    return res.status(400).json({
      success: false,
      message: '缺少必要参数',
    });
  }

  try {
    const client = getClient();
    let deletedDepts = 0;
    let deletedUsers = 0;
    const failedItems: { type: 'department' | 'user'; name: string; reason: string }[] = [];

    for (const deptId of departmentsToDelete) {
      const res = await client.deleteDepartment(deptId);
      if (res.success) {
        deletedDepts++;
      } else {
        failedItems.push({ type: 'department', name: deptId, reason: res.errMsg || '删除失败' });
      }
    }

    for (const userId of usersToDelete) {
      const res = await client.deleteUser(userId);
      if (res.success) {
        deletedUsers++;
      } else {
        failedItems.push({ type: 'user', name: userId, reason: res.errMsg || '删除失败' });
      }
    }

    return res.json({
      success: true,
      data: {
        deletedDepartments: deletedDepts,
        deletedUsers: deletedUsers,
        failedItems,
      },
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: '删除操作出错',
      error: error.message,
    });
  }
});
