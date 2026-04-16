/**
 * 文件解析器单元测试
 * 测试Excel/CSV解析、列语义检测、部门树构建
 */
import { parseCSV, parseExcel, ParseResult } from '../fileParser';

describe('fileParser', () => {
  describe('parseCSV', () => {
    it('应正确解析标准格式的CSV数据', () => {
      const csv = `部门名称,父部门,姓名,手机号,邮箱
总经办,,张三,13800138000,zhangsan@example.com
技术部,,李四,13900139000,lisi@example.com
技术部/前端组,技术部,王五,13700137000,wangwu@example.com`;

      const result = parseCSV(csv);

      expect(result.success).toBe(true);
      expect(result.departments.length).toBeGreaterThanOrEqual(3); // 总经办、技术部、技术部/前端组
      expect(result.users.length).toBe(3);
    });

    it('应正确提取部门层级关系', () => {
      const csv = `部门名称,姓名,手机号
技术部/前端组,王五,13700137000
技术部/后端组,赵六,13600136000`;

      const result = parseCSV(csv);

      expect(result.success).toBe(true);
      // 应自动创建"技术部"父部门
      const techDept = result.departments.find((d) => d.name === '技术部');
      expect(techDept).toBeDefined();
      expect(techDept?.level).toBe(1);

      const frontendDept = result.departments.find((d) => d.name === '前端组');
      expect(frontendDept).toBeDefined();
      expect(frontendDept?.level).toBe(2);
    });

    it('应在缺少必要列时返回错误', () => {
      const csv = `序号,备注
1,测试`;

      const result = parseCSV(csv);

      expect(result.success).toBe(false);
      expect(result.error).toContain('无法识别必要的列');
    });

    it('应在空文件时返回错误', () => {
      const result = parseCSV('');

      expect(result.success).toBe(false);
      expect(result.error).toContain('空');
    });

    it('应在只有表头没有数据时返回错误', () => {
      const csv = `部门名称,姓名,手机号`;

      const result = parseCSV(csv);

      expect(result.success).toBe(false);
      expect(result.error).toContain('不足');
    });

    it('应跳过空行', () => {
      const csv = `部门名称,姓名,手机号
总经办,张三,13800138000

技术部,李四,13900139000`;

      const result = parseCSV(csv);

      expect(result.success).toBe(true);
      expect(result.users.length).toBe(2);
    });

    it('应正确识别英文列名', () => {
      const csv = `department,name,mobile,email
总经办,张三,13800138000,zhangsan@test.com`;

      const result = parseCSV(csv);

      expect(result.success).toBe(true);
      expect(result.users.length).toBe(1);
      expect(result.users[0].email).toBe('zhangsan@test.com');
    });
  });

  describe('部门树构建', () => {
    it('应按层级排序部门（父部门在前）', () => {
      const csv = `部门名称,姓名,手机号
技术部/前端组/React小组,小明,13100131000
技术部/前端组,王五,13700137000
技术部,李四,13900139000`;

      const result = parseCSV(csv);

      expect(result.success).toBe(true);
      // 部门应按层级排序
      const levels = result.departments.map((d) => d.level);
      for (let i = 1; i < levels.length; i++) {
        expect(levels[i]).toBeGreaterThanOrEqual(levels[i - 1]);
      }
    });
  });
});
