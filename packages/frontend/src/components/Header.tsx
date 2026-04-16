import React from 'react';
import { Layout, Menu, Typography } from 'antd';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  HomeOutlined,
  CloudUploadOutlined,
  SwapOutlined,
  ThunderboltOutlined,
  SyncOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';

const { Header: AntHeader } = Layout;
const { Title } = Typography;

const Header: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const menuItems = [
    { key: '/dashboard', icon: <HomeOutlined />, label: '首页' },
    { key: '/upload', icon: <CloudUploadOutlined />, label: '上传' },
    { key: '/mapping', icon: <SwapOutlined />, label: '映射' },
    { key: '/progress', icon: <ThunderboltOutlined />, label: '创建进度' },
    { key: '/sync', icon: <SyncOutlined />, label: '定时同步' },
    { key: '/auth', icon: <SafetyCertificateOutlined />, label: '认证' },
  ];

  return (
    <AntHeader style={{ display: 'flex', alignItems: 'center', background: '#001529' }}>
      <Title
        level={4}
        style={{ color: '#fff', margin: '0 24px 0 0', whiteSpace: 'nowrap' }}
      >
        📋 腾讯会议通讯录导入
      </Title>
      <Menu
        theme="dark"
        mode="horizontal"
        selectedKeys={[location.pathname]}
        items={menuItems}
        onClick={({ key }) => navigate(key)}
        style={{ flex: 1, minWidth: 0 }}
      />
    </AntHeader>
  );
};

export default Header;
