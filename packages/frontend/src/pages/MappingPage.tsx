import React, { useState, useEffect } from 'react';
import { Card, Typography, Table, Select, Button, Space, Tag, Alert, message } from 'antd';
import { SwapOutlined, CheckCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

const { Title, Paragraph, Text } = Typography;
const { Option } = Select;

// 腾讯会议API支持的字段
const MEETING_FIELDS = [
  { value: 'department.name', label: '部门名称', required: true },
  { value: 'department.parentId', label: '父部门', required: false },
  { value: 'user.name', label: '姓名', required: true },
  { value: 'user.mobile', label: '手机号', required: true },
  { value: 'user.email', label: '邮箱', required: false },
  { value: 'user.userId', label: '用户ID', required: false },
  { value: '__ignore__', label: '忽略此列', required: false },
];

interface MappingItem {
  excelColumn: string;
  meetingField: string;
  label: string;
  required: boolean;
}

const MappingPage: React.FC = () => {
  const navigate = useNavigate();
  const [mappings, setMappings] = useState<MappingItem[]>([]);
  const [ignoredColumns, setIgnoredColumns] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [parsedData, setParsedData] = useState<any>(null);

  useEffect(() => {
    // 从sessionStorage获取解析数据
    const stored = sessionStorage.getItem('parsedData');
    if (stored) {
      const data = JSON.parse(stored);
      setParsedData(data);
      // 自动推断映射
      autoDetectMappings(data);
    }
  }, []);

  const autoDetectMappings = async (data: any) => {
    // 从解析数据中提取表头（模拟）
    const headers = ['部门名称', '父部门', '姓名', '手机号', '邮箱'];

    try {
      const response = await axios.post('/api/mapping/auto', {
        headers,
        fileHash: 'default',
      });

      if (response.data.success) {
        setMappings(response.data.data.mappings);
        setIgnoredColumns(response.data.data.ignoredColumns);
      }
    } catch {
      // 如果API调用失败，使用本地推断
      const localMappings: MappingItem[] = headers.map((header) => {
        const h = header.toLowerCase();
        if (h.includes('部门')) return { excelColumn: header, meetingField: 'department.name', label: '部门名称', required: true };
        if (h.includes('父部门')) return { excelColumn: header, meetingField: 'department.parentId', label: '父部门', required: false };
        if (h.includes('姓名')) return { excelColumn: header, meetingField: 'user.name', label: '姓名', required: true };
        if (h.includes('手机')) return { excelColumn: header, meetingField: 'user.mobile', label: '手机号', required: true };
        if (h.includes('邮箱')) return { excelColumn: header, meetingField: 'user.email', label: '邮箱', required: false };
        return { excelColumn: header, meetingField: '__ignore__', label: '忽略此列', required: false };
      });
      setMappings(localMappings);
    }
  };

  const handleFieldChange = (index: number, value: string) => {
    const newMappings = [...mappings];
    const field = MEETING_FIELDS.find((f) => f.value === value);
    newMappings[index] = {
      ...newMappings[index],
      meetingField: value,
      label: field?.label || '未知',
      required: field?.required || false,
    };
    setMappings(newMappings);
  };

  const handleSave = async () => {
    setLoading(true);
    try {
      await axios.post('/api/mapping/save', {
        fileHash: 'default',
        mappings,
      });
      message.success('映射配置已保存');
      // 存储映射到sessionStorage
      sessionStorage.setItem('mappingConfig', JSON.stringify(mappings));
    } catch (error: any) {
      message.error('保存失败: ' + (error.response?.data?.message || error.message));
    } finally {
      setLoading(false);
    }
  };

  const handleContinue = () => {
    // 检查必填字段是否已映射
    const requiredFields = ['department.name', 'user.name', 'user.mobile'];
    const mappedFields = mappings.map((m) => m.meetingField);
    const missing = requiredFields.filter((f) => !mappedFields.includes(f));

    if (missing.length > 0) {
      const labels = missing.map((f) => MEETING_FIELDS.find((mf) => mf.value === f)?.label).join('、');
      message.warning(`以下必填字段尚未映射：${labels}`);
      return;
    }

    handleSave();
    navigate('/progress');
  };

  const columns = [
    {
      title: '通讯录列名',
      dataIndex: 'excelColumn',
      key: 'excelColumn',
      render: (text: string) => <Text strong>{text}</Text>,
    },
    {
      title: '',
      key: 'arrow',
      width: 60,
      render: () => <SwapOutlined style={{ fontSize: 18, color: '#1677ff' }} />,
    },
    {
      title: '腾讯会议字段',
      dataIndex: 'meetingField',
      key: 'meetingField',
      render: (value: string, _record: MappingItem, index: number) => (
        <Select
          value={value}
          onChange={(val) => handleFieldChange(index, val)}
          style={{ width: 200 }}
        >
          {MEETING_FIELDS.map((field) => (
            <Option key={field.value} value={field.value}>
              {field.label}
              {field.required && <Tag color="red" style={{ marginLeft: 8 }}>必填</Tag>}
            </Option>
          ))}
        </Select>
      ),
    },
    {
      title: '状态',
      key: 'status',
      render: (_: any, record: MappingItem) => {
        if (record.meetingField === '__ignore__') {
          return <Tag color="default">已忽略</Tag>;
        }
        if (record.required) {
          return <Tag icon={<CheckCircleOutlined />} color="success">必填已映射</Tag>;
        }
        return <Tag icon={<CheckCircleOutlined />} color="blue">已映射</Tag>;
      },
    },
  ];

  return (
    <div>
      <Title level={3}>字段映射配置</Title>
      <Paragraph type="secondary">
        配置通讯录中的列与腾讯会议API字段的对应关系。系统已自动推断映射，您可以手动调整。
      </Paragraph>

      {ignoredColumns.length > 0 && (
        <Alert
          type="warning"
          icon={<WarningOutlined />}
          message="以下列将被忽略"
          description={`腾讯会议不支持以下字段，它们将不会被导入：${ignoredColumns.join('、')}`}
          style={{ marginBottom: 16 }}
        />
      )}

      <Card>
        <Table
          dataSource={mappings.map((m, i) => ({ ...m, key: i }))}
          columns={columns}
          pagination={false}
          size="middle"
        />
      </Card>

      <Space style={{ marginTop: 24 }}>
        <Button onClick={() => navigate('/upload')}>
          返回上传
        </Button>
        <Button type="primary" onClick={handleContinue}>
          确认映射，开始创建
        </Button>
      </Space>
    </div>
  );
};

export default MappingPage;
