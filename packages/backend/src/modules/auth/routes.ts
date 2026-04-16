import { Router, Request, Response } from 'express';

export const authRouter = Router();

/**
 * POST /api/auth/login
 * 企业凭证登录，获取腾讯会议API访问权限
 */
authRouter.post('/login', async (req: Request, res: Response) => {
  const { corpId, secret } = req.body;

  if (!corpId || !secret) {
    return res.status(400).json({
      success: false,
      message: '缺少必要参数：corpId 和 secret',
    });
  }

  try {
    const { getClient } = await import('../../services/tencentMeetingClient');
    const client = getClient(corpId, secret);
    const token = await client.getAccessToken();

    if (!token) {
      return res.status(401).json({
        success: false,
        message: '认证失败，请检查CorpId和Secret是否正确',
      });
    }

    return res.json({
      success: true,
      message: '认证成功',
      data: {
        hasToken: true,
      },
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: '认证过程出错',
      error: error.message,
    });
  }
});

/**
 * GET /api/auth/status
 * 检查当前认证状态
 */
authRouter.get('/status', async (_req: Request, res: Response) => {
  try {
    const { getStoredToken } = await import('../../services/tencentMeetingClient');
    const tokenInfo = getStoredToken();

    if (!tokenInfo) {
      return res.json({
        success: true,
        authenticated: false,
        message: '未认证，请先登录',
      });
    }

    const isExpired = tokenInfo.expiresAt <= Date.now();
    if (isExpired) {
      return res.json({
        success: true,
        authenticated: false,
        message: 'Token已过期，请重新登录',
      });
    }

    return res.json({
      success: true,
      authenticated: true,
      message: '已认证',
      expiresAt: new Date(tokenInfo.expiresAt).toISOString(),
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: '检查认证状态失败',
      error: error.message,
    });
  }
});

/**
 * POST /api/auth/logout
 * 登出并清除Token
 */
authRouter.post('/logout', async (_req: Request, res: Response) => {
  try {
    const { resetClient } = await import('../../services/tencentMeetingClient');
    resetClient();

    return res.json({
      success: true,
      message: '已登出',
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: '登出失败',
      error: error.message,
    });
  }
});
