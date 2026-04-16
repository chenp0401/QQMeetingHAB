import React, { useState, useCallback } from 'react';
import { Upload, Button, Card, Typography, Table, Tag, message, Alert, Space } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import type { UploadFile, RcFile } from 'antd/es/upload/interface';
import axios from 'axios';

const { Title, Paragraph } = Typography;
const { Dragger } = Upload;

interface ParsedDepartment {
  key: string;
  name: string;
  path: string;
  level: number;
}

interface ParsedUser {
  key: string;
  name: string;
  mobile: string;
  email?: string;
  departmentPath: string;
}

const UploadPage: React.FC = () => {
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [parsedDepartments, setParsedDepartments] = useState<ParsedDepartment[]>([]);
  const [parsedUsers, setParsedUsers] = useState<ParsedUser[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);

  // 部门表格列定义
  const deptColumns = [
    {
      title: '部门名称',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: '部门路径',
      dataIndex: 'path',
      key: 'path',
    },
    {
      title: '层级',
      dataIndex: 'level',
      key: 'level',
      render: (level: number) => <Tag color="blue">第{level}层</Tag>,
    },
  ];

  // 人员表格列定义
  const userColumns = [
    {
      title: '姓名',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: '手机号',
      dataIndex: 'mobile',
      key: 'mobile',
    },
    {
      title: '邮箱',
      dataIndex: 'email',
      key: 'email',
      render: (email?: string) => email || <Tag color="default">未填写</Tag>,
    },
    {
      title: '所属部门',
      dataIndex: 'departmentPath',
      key: 'departmentPath',
    },
  ];

  // 处理文件上传
  const handleUpload = useCallback(async () => {
    if (fileList.length === 0) {
      message.warning('请先选择要上传的文件');
      return;
    }

    const formData = new FormData();
    formData.append('file', fileList[0] as RcFile);

    setUploading(true);
    setParseError(null);

    try {
      const response = await axios.post('/api/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (response.data.success) {
        const { departments, users } = response.data.data;

        setParsedDepartments(
          departments.map((dept: any, index: number) => ({
            key: `dept-${index}`,
            name: dept.name,
            path: dept.path,
            level: dept.level,
          }))
        );

        setParsedUsers(
          users.map((user: any, index: number) => ({
            key: `user-${index}`,
            name: user.name,
            mobile: user.mobile,
            email: user.email,
            departmentPath: user.departmentPath,
          }))
        );

        message.success(`解析成功：${departments.length}个部门，${users.length}位人员`);

        // 存储解析结果供后续步骤使用
        sessionStorage.setItem('parsedData', JSON.stringify(response.data.data));
      } else {
        setParseError(response.data.message || '文件解析失败');
        message.error(response.data.message || '文件解析失败');
      }
    } catch (error: any) {
      const errMsg = error.response?.data?.message || error.message || '上传失败';
      setParseError(errMsg);
      message.error(errMsg);
    } finally {
      setUploading(false);
    }
  }, [fileList]);

  // 继续到映射步骤
  const goToMapping = () => {
    if (parsedDepartments.length === 0 && parsedUsers.length === 0) {
      message.warning('请先上传并解析通讯录文件');
      return;
    }
    window.location.href = '/mapping';
  };

  return (
    <div>
      <Title level={3}>上传通讯录文件</Title>
      <Paragraph type="secondary">
        上传Excel/CSV格式的通讯录文件，系统将自动解析其中的部门和人员信息
      </Paragraph>

      <Dragger
        accept=".xlsx,.xls,.csv"
        fileList={fileList}
        beforeUpload={(file) => {
          const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
          if (!['.xlsx', '.xls', '.csv'].includes(ext)) {
            message.error('仅支持 .xlsx, .xls, .csv 格式文件');
            return Upload.LIST_IGNORE;
          }
          setFileList([file]);
          return false; // 阻止自动上传
        }}
        onRemove={() => setFileList([])}
        maxCount={1}
      >
        <p className="ant-upload-drag-icon">
          <InboxOutlined />
        </p>
        <p className="ant-upload-text">点击或拖拽文件到此区域上传</p>
        <p className="ant-upload-hint">
          支持 .xlsx, .xls, .csv 格式，文件大小不超过10MB
        </p>
      </Dragger>

      <Space style={{ marginTop: 16 }}>
        <Button
          type="primary"
          onClick={handleUpload}
          loading={uploading}
          disabled={fileList.length === 0}
        >
          解析文件
        </Button>
        <Button
          type="primary"
          onClick={goToMapping}
          disabled={parsedDepartments.length === 0 && parsedUsers.length === 0}
        >
          继续：字段映射
        </Button>
      </Space>

      {parseError && (
        <Alert
          type="error"
          message="解析失败"
          description={parseError}
          closable
          onClose={() => setParseError(null)}
          style={{ marginTop: 16 }}
        />
      )}

      {parsedDepartments.length > 0 && (
        <Card title={`部门信息（${parsedDepartments.length}个）`} style={{ marginTop: 24 }}>
          <Table
            dataSource={parsedDepartments}
            columns={deptColumns}
            size="small"
            pagination={false}
            scroll={{ y: 300 }}
          />
        </Card>
      )}

      {parsedUsers.length > 0 && (
        <Card title={`人员信息（${parsedUsers.length}位）`} style={{ marginTop: 16 }}>
          <Table
            dataSource={parsedUsers}
            columns={userColumns}
            size="small"
            pagination={{ pageSize: 10 }}
            scroll={{ y: 300 }}
          />
        </Card>
      )}
    </div>
  );
};

export default UploadPage;
