import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import { parseExcel, parseCSV } from '../../utils/fileParser';
import { getStoredToken } from '../../services/tencentMeetingClient';

// multer配置：内存存储，文件大小限制10MB
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (['.xlsx', '.xls', '.csv'].includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('仅支持 .xlsx, .xls, .csv 格式文件'));
    }
  },
});

export const uploadRouter = Router();

/**
 * POST /api/upload
 * 上传并解析通讯录文件
 */
uploadRouter.post('/', upload.single('file'), async (req: Request, res: Response) => {
  // 检查认证状态（开发模式下可跳过）
  if (process.env.NODE_ENV !== 'development') {
    const tokenInfo = getStoredToken();
    if (!tokenInfo || tokenInfo.expiresAt <= Date.now()) {
      return res.status(401).json({
        success: false,
        message: '未认证或Token已过期，请先登录',
      });
    }
  }

  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: '未找到上传文件',
    });
  }

  try {
    const ext = path.extname(req.file.originalname).toLowerCase();
    let parseResult;

    if (ext === '.csv') {
      parseResult = parseCSV(req.file.buffer.toString('utf-8'));
    } else {
      parseResult = parseExcel(req.file.buffer);
    }

    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        message: parseResult.error || '文件解析失败',
      });
    }

    return res.json({
      success: true,
      message: '文件解析成功',
      data: {
        departments: parseResult.departments,
        users: parseResult.users,
        fileName: req.file.originalname,
        totalDepartments: parseResult.departments.length,
        totalUsers: parseResult.users.length,
      },
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: '文件处理出错',
      error: error.message,
    });
  }
});

/**
 * GET /api/upload/template
 * 下载通讯录模板
 */
uploadRouter.get('/template', async (_req: Request, res: Response) => {
  // 返回CSV模板内容
  const template = `部门名称,父部门,姓名,手机号,邮箱
总经办,,张三,13800138000,zhangsan@example.com
技术部,,李四,13900139000,lisi@example.com
技术部/前端组,技术部,王五,13700137000,wangwu@example.com
技术部/后端组,技术部,赵六,13600136000,zhaoliu@example.com
市场部,,钱七,13500135000,qianqi@example.com`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename=contacts_template.csv');
  return res.send('\uFEFF' + template);
});
