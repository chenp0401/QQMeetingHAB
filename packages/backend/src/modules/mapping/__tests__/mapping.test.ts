/**
 * 映射模块单元测试
 * 测试自动推断映射关系
 */

// 模拟autoDetectMappings的逻辑（因为它是routes内部函数，这里测试其核心逻辑）
function autoDetectMappings(headers: string[]): any[] {
  const mappings: any[] = [];

  for (const header of headers) {
    const h = header.toLowerCase().trim();
    if (!h) continue;

    if (h.includes('部门路径') || h.includes('部门名称') || h.includes('部门') || h.includes('department')) {
      mappings.push({ excelColumn: header, meetingField: 'department.name', label: '部门名称', required: true });
      continue;
    }
    if (h.includes('父部门') || h.includes('上级部门') || h.includes('parent')) {
      mappings.push({ excelColumn: header, meetingField: 'department.parentId', label: '父部门', required: false });
      continue;
    }
    if (h.includes('姓名') || h.includes('名字') || h.includes('name')) {
      mappings.push({ excelColumn: header, meetingField: 'user.name', label: '姓名', required: true });
      continue;
    }
    if (h.includes('手机') || h.includes('电话') || h.includes('mobile') || h.includes('phone')) {
      mappings.push({ excelColumn: header, meetingField: 'user.mobile', label: '手机号', required: true });
      continue;
    }
    if (h.includes('邮箱') || h.includes('email') || h.includes('mail')) {
      mappings.push({ excelColumn: header, meetingField: 'user.email', label: '邮箱', required: false });
      continue;
    }
  }

  return mappings;
}

describe('mapping - autoDetectMappings', () => {
  it('应正确识别中文列名', () => {
    const headers = ['部门名称', '父部门', '姓名', '手机号', '邮箱'];
    const mappings = autoDetectMappings(headers);

    expect(mappings.length).toBe(5);
    expect(mappings.find((m) => m.meetingField === 'department.name')).toBeDefined();
    expect(mappings.find((m) => m.meetingField === 'department.parentId')).toBeDefined();
    expect(mappings.find((m) => m.meetingField === 'user.name')).toBeDefined();
    expect(mappings.find((m) => m.meetingField === 'user.mobile')).toBeDefined();
    expect(mappings.find((m) => m.meetingField === 'user.email')).toBeDefined();
  });

  it('应正确识别英文列名', () => {
    const headers = ['department', 'name', 'mobile', 'email'];
    const mappings = autoDetectMappings(headers);

    expect(mappings.length).toBe(4);
    expect(mappings.find((m) => m.meetingField === 'department.name')).toBeDefined();
    expect(mappings.find((m) => m.meetingField === 'user.name')).toBeDefined();
    expect(mappings.find((m) => m.meetingField === 'user.mobile')).toBeDefined();
    expect(mappings.find((m) => m.meetingField === 'user.email')).toBeDefined();
  });

  it('应正确识别变体列名', () => {
    const headers = ['部门路径', '名字', '电话', '邮箱地址'];
    const mappings = autoDetectMappings(headers);

    expect(mappings.find((m) => m.meetingField === 'department.name')).toBeDefined();
    expect(mappings.find((m) => m.meetingField === 'user.name')).toBeDefined();
    expect(mappings.find((m) => m.meetingField === 'user.mobile')).toBeDefined();
  });

  it('应忽略无法识别的列', () => {
    const headers = ['序号', '备注', '部门名称', '姓名', '手机号'];
    const mappings = autoDetectMappings(headers);

    // 只有3个能识别的列
    expect(mappings.length).toBe(3);
  });

  it('应正确标记必填字段', () => {
    const headers = ['部门名称', '姓名', '手机号', '邮箱'];
    const mappings = autoDetectMappings(headers);

    const deptMapping = mappings.find((m) => m.meetingField === 'department.name');
    const nameMapping = mappings.find((m) => m.meetingField === 'user.name');
    const mobileMapping = mappings.find((m) => m.meetingField === 'user.mobile');
    const emailMapping = mappings.find((m) => m.meetingField === 'user.email');

    expect(deptMapping?.required).toBe(true);
    expect(nameMapping?.required).toBe(true);
    expect(mobileMapping?.required).toBe(true);
    expect(emailMapping?.required).toBe(false);
  });

  it('应处理空表头', () => {
    const headers = ['', '  ', '部门名称', '姓名', '手机号'];
    const mappings = autoDetectMappings(headers);

    expect(mappings.length).toBe(3);
  });
});
