import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Card, Typography, Table, Tag, Button, Space, Progress, Statistic, Row, Col, Alert, message } from 'antd';
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  LoadingOutlined,
  ClockCircleOutlined,
  ReloadOutlined,
  PlayCircleOutlined,
} from '@ant-design/icons';
import axios from 'axios';

const { Title, Paragraph } = Typography;

interface DeptStatus {
  key: string;
  name: string;
  path: string;
  status: 'pending' | 'creating' | 'created' | 'failed';
  meetingDeptId?: string;
  errMsg?: string;
}

interface UserStatus {
  key: string;
  name: string;
  mobile: string;
  departmentPath: string;
  status: 'pending' | 'creating' | 'created' | 'failed';
  meetingUserId?: string;
  errMsg?: string;
}

interface TaskSummary {
  successCount: number;
  failCount: number;
  skipCount: number;
  failDetails: { name: string; reason: string }[];
}

const ProgressPage: React.FC = () => {
  const [taskId, setTaskId] = useState<string | null>(null);
  const [taskStatus, setTaskStatus] = useState<string>('pending');
  const [departments, setDepartments] = useState<DeptStatus[]>([]);
  const [users, setUsers] = useState<UserStatus[]>([]);
  const [summary, setSummary] = useState<TaskSummary | null>(null);
  const [starting, setStarting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const pollingRef = useRef<NodeJS.Timeout | null>(null);

  // 状态图标映射
  const statusIcon = (status: string) => {
    switch (status) {
      case 'created': return <CheckCircleOutlined style={{ color: '#52c41a' }} />;
      case 'failed': return <CloseCircleOutlined style={{ color: '#ff4d4f' }} />;
      case 'creating': return <LoadingOutlined style={{ color: '#1677ff' }} />;
      default: return <ClockCircleOutlined style={{ color: '#d9d9d9' }} />;
    }
  };

  const statusTag = (status: string, errMsg?: string) => {
    switch (status) {
      case 'created': return <Tag color="success">已创建</Tag>;
      case 'failed': return <Tag color="error" title={errMsg}>创建失败</Tag>;
      case 'creating': return <Tag color="processing">创建中...</Tag>;
      default: return <Tag color="default">待创建</Tag>;
    }
  };

  // 轮询任务状态
  const pollTaskStatus = useCallback(async (id: string) => {
    try {
      const response = await axios.get(`/api/create/status/${id}`);
      if (response.data.success) {
        const data = response.data.data;
        setTaskStatus(data.status);
        setDepartments(data.departments.map((d: any, i: number) => ({ ...d, key: `dept-${i}` })));
        setUsers(data.users.map((u: any, i: number) => ({ ...u, key: `user-${i}` })));
        if (data.summary) {
          setSummary(data.summary);
        }

        // 如果任务完成或失败，停止轮询
        if (data.status === 'completed' || data.status === 'failed') {
          if (pollingRef.current) {
            clearInterval(pollingRef.current);
            pollingRef.current = null;
          }
          if (data.status === 'completed') {
            message.success('全部创建完成！');
          }
        }
      }
    } catch (error) {
      console.error('轮询任务状态失败:', error);
    }
  }, []);

  // 连接WebSocket
  useEffect(() => {
    const wsUrl = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws/progress`;
    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.type === 'progress' && data.taskId === taskId) {
          pollTaskStatus(data.taskId);
        }
        if (data.type === 'complete' && data.taskId === taskId) {
          pollTaskStatus(data.taskId);
          message.success('全部创建完成！');
        }
      };

      ws.onerror = () => {
        console.warn('WebSocket连接失败，使用HTTP轮询');
      };
    } catch {
      console.warn('WebSocket不可用，使用HTTP轮询');
    }

    return () => {
      if (wsRef.current) wsRef.current.close();
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [taskId, pollTaskStatus]);

  // 开始创建任务
  const handleStart = async () => {
    const stored = sessionStorage.getItem('parsedData');
    if (!stored) {
      message.warning('请先上传并解析通讯录文件');
      return;
    }

    const parsedData = JSON.parse(stored);
    setStarting(true);

    try {
      const response = await axios.post('/api/create/start', {
        departments: parsedData.departments,
        users: parsedData.users,
      });

      if (response.data.success) {
        const id = response.data.data.taskId;
        setTaskId(id);
        setTaskStatus('running');
        message.info('创建任务已启动');

        // 启动轮询
        pollingRef.current = setInterval(() => pollTaskStatus(id), 2000);
      } else {
        message.error(response.data.message || '启动失败');
      }
    } catch (error: any) {
      message.error('启动创建任务失败: ' + (error.response?.data?.message || error.message));
    } finally {
      setStarting(false);
    }
  };

  // 重试失败项
  const handleRetry = async () => {
    if (!taskId) return;
    setRetrying(true);

    try {
      const response = await axios.post(`/api/create/retry/${taskId}`);
      if (response.data.success) {
        setTaskStatus('running');
        setSummary(null);
        message.info('正在重试失败项...');
        pollingRef.current = setInterval(() => pollTaskStatus(taskId), 2000);
      }
    } catch (error: any) {
      message.error('重试失败: ' + (error.response?.data?.message || error.message));
    } finally {
      setRetrying(false);
    }
  };

  // 计算进度
  const totalItems = departments.length + users.length;
  const completedItems = [...departments, ...users].filter(
    (item) => item.status === 'created' || item.status === 'failed'
  ).length;
  const progressPercent = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;

  const deptColumns = [
    { title: '', key: 'icon', width: 40, render: (_: any, r: DeptStatus) => statusIcon(r.status) },
    { title: '部门名称', dataIndex: 'name', key: 'name' },
    { title: '部门路径', dataIndex: 'path', key: 'path' },
    { title: '状态', key: 'status', render: (_: any, r: DeptStatus) => statusTag(r.status, r.errMsg) },
    { title: '腾讯会议ID', dataIndex: 'meetingDeptId', key: 'meetingDeptId', render: (v: string) => v || '-' },
    { title: '错误信息', dataIndex: 'errMsg', key: 'errMsg', render: (v: string) => v ? <Tag color="error">{v}</Tag> : '-' },
  ];

  const userColumns = [
    { title: '', key: 'icon', width: 40, render: (_: any, r: UserStatus) => statusIcon(r.status) },
    { title: '姓名', dataIndex: 'name', key: 'name' },
    { title: '手机号', dataIndex: 'mobile', key: 'mobile' },
    { title: '所属部门', dataIndex: 'departmentPath', key: 'departmentPath' },
    { title: '状态', key: 'status', render: (_: any, r: UserStatus) => statusTag(r.status, r.errMsg) },
    { title: '错误信息', dataIndex: 'errMsg', key: 'errMsg', render: (v: string) => v ? <Tag color="error">{v}</Tag> : '-' },
  ];

  return (
    <div>
      <Title level={3}>创建进度</Title>
      <Paragraph type="secondary">
        实时查看部门和人员在腾讯会议中的创建进度
      </Paragraph>

      {/* 操作按钮 */}
      <Space style={{ marginBottom: 24 }}>
        <Button
          type="primary"
          icon={<PlayCircleOutlined />}
          onClick={handleStart}
          loading={starting}
          disabled={taskStatus === 'running'}
        >
          开始创建
        </Button>
        {summary && summary.failCount > 0 && (
          <Button
            icon={<ReloadOutlined />}
            onClick={handleRetry}
            loading={retrying}
          >
            重试失败项（{summary.failCount}项）
          </Button>
        )}
      </Space>

      {/* 进度条 */}
      {taskId && (
        <Card style={{ marginBottom: 24 }}>
          <Progress
            percent={progressPercent}
            status={taskStatus === 'failed' ? 'exception' : taskStatus === 'completed' ? 'success' : 'active'}
            format={() => `${completedItems}/${totalItems}`}
          />
        </Card>
      )}

      {/* 统计信息 */}
      {summary && (
        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={8}>
            <Card>
              <Statistic title="成功" value={summary.successCount} valueStyle={{ color: '#3f8600' }} prefix={<CheckCircleOutlined />} />
            </Card>
          </Col>
          <Col span={8}>
            <Card>
              <Statistic title="失败" value={summary.failCount} valueStyle={{ color: '#cf1322' }} prefix={<CloseCircleOutlined />} />
            </Card>
          </Col>
          <Col span={8}>
            <Card>
              <Statistic title="跳过" value={summary.skipCount} valueStyle={{ color: '#999' }} prefix={<ClockCircleOutlined />} />
            </Card>
          </Col>
        </Row>
      )}

      {/* 完成提示 */}
      {taskStatus === 'completed' && (
        <Alert
          type="success"
          message="全部创建完成"
          description={`成功 ${summary?.successCount || 0} 项，失败 ${summary?.failCount || 0} 项`}
          showIcon
          style={{ marginBottom: 24 }}
        />
      )}

      {/* 部门创建进度 */}
      {departments.length > 0 && (
        <Card title={`部门创建进度（${departments.filter(d => d.status === 'created').length}/${departments.length}）`} style={{ marginBottom: 16 }}>
          <Table dataSource={departments} columns={deptColumns} size="small" pagination={false} scroll={{ y: 300 }} />
        </Card>
      )}

      {/* 人员创建进度 */}
      {users.length > 0 && (
        <Card title={`人员创建进度（${users.filter(u => u.status === 'created').length}/${users.length}）`}>
          <Table dataSource={users} columns={userColumns} size="small" pagination={{ pageSize: 10 }} scroll={{ y: 300 }} />
        </Card>
      )}
    </div>
  );
};

export default ProgressPage;
