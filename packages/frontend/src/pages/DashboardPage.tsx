import React from 'react';
import { Card, Typography, Steps, Button, Space } from 'antd';
import { useNavigate } from 'react-router-dom';
import { CloudUploadOutlined, SwapOutlined, CloudServerOutlined, SyncOutlined } from '@ant-design/icons';

const { Title, Paragraph } = Typography;

const DashboardPage: React.FC = () => {
  const navigate = useNavigate();

  const steps = [
    {
      title: '上传通讯录',
      description: '上传Excel/CSV格式通讯录文件',
      icon: <CloudUploadOutlined />,
      path: '/upload',
    },
    {
      title: '字段映射',
      description: '配置通讯录列与腾讯会议字段的映射关系',
      icon: <SwapOutlined />,
      path: '/mapping',
    },
    {
      title: '自动创建',
      description: '在腾讯会议中创建部门和人员',
      icon: <CloudServerOutlined />,
      path: '/progress',
    },
    {
      title: '定时同步',
      description: '设置定时更新周期，保持通讯录同步',
      icon: <SyncOutlined />,
      path: '/sync',
    },
  ];

  return (
    <div>
      <Title level={2}>腾讯会议通讯录自动导入系统</Title>
      <Paragraph>
        通过上传Excel/CSV格式的通讯录文件，自动在腾讯会议中创建对应的部门和人员。
        整个过程透明可视，您可以实时查看执行进度。
      </Paragraph>

      <Card style={{ marginTop: 24 }}>
        <Steps
          direction="vertical"
          current={-1}
          items={steps.map((step) => ({
            title: step.title,
            description: step.description,
            icon: step.icon,
          }))}
        />
      </Card>

      <Space style={{ marginTop: 24 }}>
        <Button type="primary" onClick={() => navigate('/upload')}>
          开始使用
        </Button>
        <Button onClick={() => navigate('/auth')}>
          修改认证配置
        </Button>
      </Space>
    </div>
  );
};

export default DashboardPage;
