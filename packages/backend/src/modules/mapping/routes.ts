import { Router, Request, Response } from 'express';

export const mappingRouter = Router();

// 映射配置存储（按文件格式哈希键）
interface MappingConfig {
  fileHash: string;
  mappings: {
    excelColumn: string;
    meetingField: string;
    required: boolean;
  }[];
  ignoredColumns: string[];
  createdAt: string;
}

// 内存存储（生产环境应使用数据库）
const mappingStore = new Map<string, MappingConfig>();

// 腾讯会议API支持的字段
const MEETING_API_FIELDS = {
  department: {
    name: { apiField: 'name', label: '部门名称', required: true },
    parentId: { apiField: 'parentid', label: '父部门ID', required: false },
    order: { apiField: 'order', label: '排序', required: false },
  },
  user: {
    userId: { apiField: 'userid', label: '用户ID', required: true },
    name: { apiField: 'name', label: '姓名', required: true },
    mobile: { apiField: 'mobile', label: '手机号', required: true },
    deptId: { apiField: 'dept_id', label: '部门ID', required: true },
    email: { apiField: 'email', label: '邮箱', required: false },
  },
};

/**
 * POST /api/mapping/auto
 * 自动推断映射关系
 */
mappingRouter.post('/auto', async (req: Request, res: Response) => {
  const { headers, fileHash } = req.body;

  if (!headers || !Array.isArray(headers) || !fileHash) {
    return res.status(400).json({
      success: false,
      message: '缺少必要参数：headers 和 fileHash',
    });
  }

  // 自动推断映射关系
  const mappings = autoDetectMappings(headers);

  // 识别不支持的列
  const mappedFields = new Set(mappings.map((m: any) => m.excelColumn));
  const ignoredColumns = headers.filter(
    (h: string) => !mappedFields.has(h) && h.trim() !== ''
  );

  const config: MappingConfig = {
    fileHash,
    mappings,
    ignoredColumns,
    createdAt: new Date().toISOString(),
  };

  mappingStore.set(fileHash, config);

  return res.json({
    success: true,
    data: config,
  });
});

/**
 * POST /api/mapping/save
 * 保存映射配置
 */
mappingRouter.post('/save', async (req: Request, res: Response) => {
  const { fileHash, mappings } = req.body;

  if (!fileHash || !mappings) {
    return res.status(400).json({
      success: false,
      message: '缺少必要参数',
    });
  }

  const config: MappingConfig = {
    fileHash,
    mappings,
    ignoredColumns: [],
    createdAt: new Date().toISOString(),
  };

  mappingStore.set(fileHash, config);

  return res.json({
    success: true,
    message: '映射配置已保存',
  });
});

/**
 * GET /api/mapping/load/:fileHash
 * 加载映射配置
 */
mappingRouter.get('/load/:fileHash', async (req: Request, res: Response) => {
  const { fileHash } = req.params;
  const config = mappingStore.get(fileHash);

  if (!config) {
    return res.status(404).json({
      success: false,
      message: '未找到该文件的映射配置',
    });
  }

  return res.json({
    success: true,
    data: config,
  });
});

/**
 * 自动推断列与字段的映射关系
 */
function autoDetectMappings(headers: string[]): any[] {
  const mappings: any[] = [];

  for (const header of headers) {
    const h = header.toLowerCase().trim();
    if (!h) continue;

    // 父部门匹配（必须在"部门"之前，因为"父部门"包含"部门"）
    if (h.includes('父部门') || h.includes('上级部门') || h.includes('parent')) {
      mappings.push({
        excelColumn: header,
        meetingField: 'department.parentId',
        label: '父部门',
        required: false,
      });
      continue;
    }

    // 部门相关匹配
    if (
      h.includes('部门路径') ||
      h.includes('部门名称') ||
      h.includes('部门') ||
      h.includes('department')
    ) {
      mappings.push({
        excelColumn: header,
        meetingField: 'department.name',
        label: '部门名称',
        required: true,
      });
      continue;
    }

    // 人员相关匹配
    if (h.includes('姓名') || h.includes('名字') || h.includes('name')) {
      mappings.push({
        excelColumn: header,
        meetingField: 'user.name',
        label: '姓名',
        required: true,
      });
      continue;
    }

    if (
      h.includes('手机') ||
      h.includes('电话') ||
      h.includes('mobile') ||
      h.includes('phone')
    ) {
      mappings.push({
        excelColumn: header,
        meetingField: 'user.mobile',
        label: '手机号',
        required: true,
      });
      continue;
    }

    if (h.includes('邮箱') || h.includes('email') || h.includes('mail')) {
      mappings.push({
        excelColumn: header,
        meetingField: 'user.email',
        label: '邮箱',
        required: false,
      });
      continue;
    }
  }

  return mappings;
}

export { MEETING_API_FIELDS };
