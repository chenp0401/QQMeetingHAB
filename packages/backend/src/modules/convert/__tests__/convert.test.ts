/**
 * 格式转换模块单元测试
 * 测试部门→API格式、人员→API格式的转换
 */
import { convertDepartment, convertUser } from '../../modules/convert/routes';

describe('convert', () => {
  describe('convertDepartment', () => {
    it('应将部门数据转换为腾讯会议API格式', () => {
      const result = convertDepartment({
        name: '技术部',
        parentId: null,
        level: 1,
      });

      expect(result).toEqual({
        name: '技术部',
        parentid: 1, // 根部门parentid为1
        order: 0,
      });
    });

    it('应正确处理有父部门的情况', () => {
      const result = convertDepartment({
        name: '前端组',
        parentId: '100',
        level: 2,
        order: 5,
      });

      expect(result).toEqual({
        name: '前端组',
        parentid: 100,
        order: 5,
      });
    });
  });

  describe('convertUser', () => {
    it('应将人员数据转换为腾讯会议API格式', () => {
      const deptIdMap = new Map<string, string>();
      deptIdMap.set('技术部', '100');

      const result = convertUser(
        {
          name: '张三',
          mobile: '13800138000',
          email: 'zhangsan@test.com',
          departmentPath: '技术部',
        },
        deptIdMap
      );

      expect(result).not.toBeNull();
      expect(result!.userid).toBe('13800138000');
      expect(result!.name).toBe('张三');
      expect(result!.mobile).toBe('13800138000');
      expect(result!.department).toEqual([100]);
      expect(result!.email).toBe('zhangsan@test.com');
    });

    it('应在找不到部门ID时返回null', () => {
      const deptIdMap = new Map<string, string>();

      const result = convertUser(
        {
          name: '张三',
          mobile: '13800138000',
          departmentPath: '不存在的部门',
        },
        deptIdMap
      );

      expect(result).toBeNull();
    });

    it('应在没有邮箱时正确处理', () => {
      const deptIdMap = new Map<string, string>();
      deptIdMap.set('技术部', '100');

      const result = convertUser(
        {
          name: '李四',
          mobile: '13900139000',
          departmentPath: '技术部',
        },
        deptIdMap
      );

      expect(result).not.toBeNull();
      expect(result!.email).toBeUndefined();
    });
  });
});
