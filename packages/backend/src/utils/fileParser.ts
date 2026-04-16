import * as xlsx from 'xlsx';
import * as Papa from 'papaparse';

/**
 * 部门层级信息
 */
export interface DepartmentNode {
  name: string;
  path: string; // 如 "总经办" 或 "技术部/前端组"
  parentId: string | null;
  level: number; // 层级深度，从1开始
  children: DepartmentNode[];
}

/**
 * 人员信息
 */
export interface UserInfo {
  name: string;
  mobile: string;
  email?: string;
  departmentPath: string; // 所属部门路径，如 "技术部/前端组"
}

/**
 * 解析结果
 */
export interface ParseResult {
  success: boolean;
  error?: string;
  departments: DepartmentNode[];
  users: UserInfo[];
}

/**
 * 解析Excel文件（.xlsx/.xls）
 * 提取部门层级树和人员信息列表
 */
export function parseExcel(buffer: Buffer): ParseResult {
  try {
    const workbook = xlsx.read(buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];

    // 转为JSON数组
    const data: any[][] = xlsx.utils.sheet_to_json(sheet, { header: 1 });

    if (!data || data.length === 0) {
      return { success: false, error: '文件内容为空', departments: [], users: [] };
    }

    return parseData(data);
  } catch (error: any) {
    return { success: false, error: `Excel解析失败: ${error.message}`, departments: [], users: [] };
  }
}

/**
 * 解析CSV文件
 */
export function parseCSV(csvString: string): ParseResult {
  try {
    // 去除UTF-8 BOM头
    const cleanCsv = csvString.replace(/^\uFEFF/, '');

    const result = Papa.parse(cleanCsv, {
      header: false,
      skipEmptyLines: true,
    });

    if (!result.data || result.data.length === 0) {
      return { success: false, error: 'CSV文件内容为空', departments: [], users: [] };
    }

    return parseData(result.data as any[][]);
  } catch (error: any) {
    return { success: false, error: `CSV解析失败: ${error.message}`, departments: [], users: [] };
  }
}

/**
 * 通用数据解析逻辑
 * 支持多种常见通讯录格式：
 * 格式1：部门名称 | 父部门 | 姓名 | 手机号 | 邮箱
 * 格式2：姓名 | 手机号 | 邮箱 | 部门
 */
function parseData(data: any[][]): ParseResult {
  if (data.length < 2) {
    return { success: false, error: '数据行数不足，至少需要表头和一行数据', departments: [], users: [] };
  }

  // 第一行作为表头
  const headers = data[0].map((h: any) => String(h).trim());
  const rows = data.slice(1).filter((row: any[]) => row.some((cell) => cell !== null && cell !== ''));

  // 尝试识别列的语义
  const colMap = detectColumns(headers);

  if (colMap.department === undefined || colMap.name === undefined || colMap.mobile === undefined) {
    return {
      success: false,
      error: '无法识别必要的列。需要至少包含：部门名称（或部门路径）、姓名、手机号',
      departments: [],
      users: [],
    };
  }

  // 构建部门树和人员列表
  const departmentMap = new Map<string, DepartmentNode>();
  const users: UserInfo[] = [];

  for (const row of rows) {
    const deptPath = String(row[colMap.department] || '').trim();
    const name = String(row[colMap.name] || '').trim();
    const mobile = String(row[colMap.mobile] || '').trim();
    const email = colMap.email !== undefined ? String(row[colMap.email] || '').trim() : undefined;

    if (!deptPath || !name || !mobile) continue;

    // 构建部门层级
    buildDepartmentTree(deptPath, departmentMap);

    // 添加人员信息
    users.push({
      name,
      mobile,
      email: email || undefined,
      departmentPath: deptPath,
    });
  }

  // 将部门Map转为树形数组
  const departments = buildDepartmentList(departmentMap);

  return {
    success: true,
    departments,
    users,
  };
}

/**
 * 自动检测列的语义
 */
interface ColumnMap {
  department?: number;
  parentDepartment?: number;
  name?: number;
  mobile?: number;
  email?: number;
}

function detectColumns(headers: string[]): ColumnMap {
  const colMap: ColumnMap = {};
  const normalizedHeaders = headers.map((h) => h.toLowerCase());

  // 识别父部门列（必须在"部门"之前检测，因为"父部门"包含"部门"）
  const parentDeptIdx = normalizedHeaders.findIndex((h) =>
    h.includes('父部门') || h.includes('上级部门') || h.includes('parent')
  );
  if (parentDeptIdx >= 0) colMap.parentDepartment = parentDeptIdx;

  // 识别部门列（排除已识别为父部门的列）
  const deptIdx = normalizedHeaders.findIndex((h, idx) =>
    idx !== parentDeptIdx && (
      h.includes('部门路径') || h.includes('部门名称') || h.includes('部门') || h.includes('department')
    )
  );
  if (deptIdx >= 0) colMap.department = deptIdx;

  // 识别姓名列
  const nameIdx = normalizedHeaders.findIndex((h) =>
    h.includes('姓名') || h.includes('名字') || h.includes('name')
  );
  if (nameIdx >= 0) colMap.name = nameIdx;

  // 识别手机号列
  const mobileIdx = normalizedHeaders.findIndex((h) =>
    h.includes('手机') || h.includes('电话') || h.includes('mobile') || h.includes('phone')
  );
  if (mobileIdx >= 0) colMap.mobile = mobileIdx;

  // 识别邮箱列
  const emailIdx = normalizedHeaders.findIndex((h) =>
    h.includes('邮箱') || h.includes('email') || h.includes('mail')
  );
  if (emailIdx >= 0) colMap.email = emailIdx;

  return colMap;
}

/**
 * 根据部门路径构建部门树
 * 支持格式："技术部/前端组" 表示技术部下的前端组
 */
function buildDepartmentTree(
  deptPath: string,
  departmentMap: Map<string, DepartmentNode>
): void {
  const parts = deptPath.split('/').map((p) => p.trim()).filter(Boolean);

  let currentPath = '';
  for (let i = 0; i < parts.length; i++) {
    const parentPath = currentPath;
    currentPath = currentPath ? `${currentPath}/${parts[i]}` : parts[i];

    if (!departmentMap.has(currentPath)) {
      departmentMap.set(currentPath, {
        name: parts[i],
        path: currentPath,
        parentId: i > 0 ? parentPath : null,
        level: i + 1,
        children: [],
      });
    }
  }
}

/**
 * 将部门Map转为有序列表（按层级排序）
 */
function buildDepartmentList(
  departmentMap: Map<string, DepartmentNode>
): DepartmentNode[] {
  const departments = Array.from(departmentMap.values());

  // 按层级排序，确保先创建父部门
  departments.sort((a, b) => a.level - b.level);

  // 构建父子关系
  for (const dept of departments) {
    if (dept.parentId) {
      const parent = departmentMap.get(dept.parentId);
      if (parent) {
        parent.children.push(dept);
      }
    }
  }

  return departments;
}
