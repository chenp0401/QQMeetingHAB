import { Router, Request, Response } from 'express';

export const convertRouter = Router();

/**
 * 通讯录数据转换模块
 * 将解析后的通讯录数据转换为腾讯会议API所需的格式
 */

/**
 * 部门数据 → 腾讯会议"创建部门"API请求格式
 * API文档: https://cloud.tencent.com/document/product/1095/60794
 */
interface DepartmentConvertResult {
  name: string;
  parentid: number;
  order?: number;
}

function convertDepartment(dept: {
  name: string;
  parentId: string | null;
  level: number;
  order?: number;
}): DepartmentConvertResult {
  return {
    name: dept.name,
    parentid: dept.parentId ? parseInt(dept.parentId, 10) : 1, // 根部门的parentid为1
    order: dept.order || 0,
  };
}

/**
 * 人员数据 → 腾讯会议"创建用户"API请求格式
 * API文档: https://cloud.tencent.com/document/product/1095/43675
 */
interface UserConvertResult {
  userid: string;
  name: string;
  mobile: string;
  department: number[];
  email?: string;
}

function convertUser(user: {
  name: string;
  mobile: string;
  email?: string;
  departmentPath: string;
}, deptIdMap: Map<string, string>): UserConvertResult | null {
  // 根据部门路径查找对应的腾讯会议部门ID
  const deptId = deptIdMap.get(user.departmentPath);
  if (!deptId) {
    return null; // 无法找到对应部门ID
  }

  return {
    userid: user.mobile, // 默认使用手机号作为userid
    name: user.name,
    mobile: user.mobile,
    department: [parseInt(deptId, 10)],
    email: user.email,
  };
}

/**
 * POST /api/convert/preview
 * 预览转换后的数据
 */
convertRouter.post('/preview', async (req: Request, res: Response) => {
  const { departments, users, mapping } = req.body;

  if (!departments || !users) {
    return res.status(400).json({
      success: false,
      message: '缺少必要参数：departments 和 users',
    });
  }

  try {
    // 应用映射转换
    const convertedDepts = departments.map((dept: any) =>
      convertDepartment({
        name: dept.name,
        parentId: dept.parentId,
        level: dept.level,
        order: dept.order,
      })
    );

    // 构建部门路径→部门ID的映射（预览阶段使用临时ID）
    const deptIdMap = new Map<string, string>();
    departments.forEach((dept: any, index: number) => {
      deptIdMap.set(dept.path, String(index + 1)); // 临时ID，实际创建后会替换
    });

    const convertedUsers = users
      .map((user: any) => convertUser(user, deptIdMap))
      .filter((u: any) => u !== null);

    // 检查缺失字段
    const missingFields: string[] = [];
    convertedUsers.forEach((user: any, index: number) => {
      const original = users[index];
      if (!original.mobile) missingFields.push(`第${index + 1}行: 缺少手机号`);
      if (!original.name) missingFields.push(`第${index + 1}行: 缺少姓名`);
    });

    return res.json({
      success: true,
      data: {
        departments: convertedDepts,
        users: convertedUsers,
        missingFields,
        totalDepartments: convertedDepts.length,
        totalUsers: convertedUsers.length,
      },
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: '数据转换失败',
      error: error.message,
    });
  }
});

export { convertDepartment, convertUser };
