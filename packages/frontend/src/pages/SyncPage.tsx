import React, { useState, useEffect } from 'react';
import { Card, Typography, Radio, Button, Space, Switch, Descriptions, Tag, message, Alert, Table } from 'antd';
import { SyncOutlined, ClockCircleOutlined, CheckCircleOutlined } from '@ant-design/icons';
import axios from 'axios';

const { Title, Paragraph } = Typography;

type ScheduleType = 'daily' | 'weekly' | 'monthly';

interface SyncConfig {
  schedule: ScheduleType | null;
  cronExpression?: string;
  enabled: boolean;
  lastSyncAt?: string;
  nextSyncAt?: string;
}

const SyncPage: React.FC = () => {
  const [config, setConfig] = useState<SyncConfig>({ schedule: null, enabled: false });
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<any>(null);

  useEffect(() => {
    loadConfig();
  }, []);

  const loadConfig = async () => {
    try {
      const response = await axios.get('/api/sync/config');
      if (response.data.success && response.data.data) {
        setConfig(response.data.data);
      }
    } catch (error) {
      console.error('加载同步配置失败:', error);
    }
  };

  const handleSave = async () => {
    if (!config.schedule) {
      message.warning('请选择同步周期');
      return;
    }

    setSaving(true);
    try {
      const response = await axios.post('/api/sync/config', {
        schedule: config.schedule,
        enabled: config.enabled,
      });

      if (response.data.success) {
        message.success('同步配置已保存');
        setConfig((prev) => ({
          ...prev,
          cronExpression: response.data.data.cronExpression,
        }));
      }
    } catch (error: any) {
      message.error('保存失败: ' + (error.response?.data?.message || error.message));
    } finally {
      setSaving(false);
    }
  };

  const handleManualSync = async () => {
    const stored = sessionStorage.getItem('parsedData');
    if (!stored) {
      message.warning('请先上传通讯录文件');
      return;
    }

    setSyncing(true);
    setSyncResult(null);

    try {
      const parsedData = JSON.parse(stored);
      const response = await axios.post('/api/sync/execute', {
        departments: parsedData.departments,
        users: parsedData.users,
        existingDepartments: [], // 实际应从腾讯会议API获取
        existingUsers: [],
      });

      if (response.data.success) {
        setSyncResult(response.data.data);
        message.success('同步完成');
      }
    } catch (error: any) {
      message.error('同步失败: ' + (error.response?.data?.message || error.message));
    } finally {
      setSyncing(false);
    }
  };

  const scheduleLabels: Record<ScheduleType, string> = {
    daily: '每天凌晨2:00',
    weekly: '每周一凌晨2:00',
    monthly: '每月1日凌晨2:00',
  };

  const resultColumns = [
    { title: '类型', dataIndex: 'type', key: 'type', render: (v: string) => v === 'department' ? <Tag color="blue">部门</Tag> : <Tag color="green">人员</Tag> },
    { title: '名称', dataIndex: 'name', key: 'name' },
    { title: '失败原因', dataIndex: 'reason', key: 'reason' },
  ];

  return (
    <div>
      <Title level={3}>定时同步设置</Title>
      <Paragraph type="secondary">
        设置定时更新周期，系统将自动检查通讯录变更并同步到腾讯会议
      </Paragraph>

      {/* 同步周期设置 */}
      <Card title="同步周期" style={{ marginBottom: 24 }}>
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
          <div>
            <Paragraph>选择同步频率：</Paragraph>
            <Radio.Group
              value={config.schedule}
              onChange={(e) => setConfig((prev) => ({ ...prev, schedule: e.target.value }))}
            >
              <Radio.Button value="daily">每天</Radio.Button>
              <Radio.Button value="weekly">每周</Radio.Button>
              <Radio.Button value="monthly">每月</Radio.Button>
            </Radio.Group>
          </div>

          <div>
            <Space>
              <span>启用定时同步：</span>
              <Switch
                checked={config.enabled}
                onChange={(checked) => setConfig((prev) => ({ ...prev, enabled: checked }))}
              />
            </Space>
          </div>

          <Button type="primary" onClick={handleSave} loading={saving}>
            保存配置
          </Button>
        </Space>
      </Card>

      {/* 当前配置信息 */}
      <Card title="当前配置" style={{ marginBottom: 24 }}>
        <Descriptions column={2}>
          <Descriptions.Item label="同步周期">
            {config.schedule ? scheduleLabels[config.schedule] : '未设置'}
          </Descriptions.Item>
          <Descriptions.Item label="状态">
            {config.enabled ? (
              <Tag icon={<CheckCircleOutlined />} color="success">已启用</Tag>
            ) : (
              <Tag color="default">未启用</Tag>
            )}
          </Descriptions.Item>
          <Descriptions.Item label="Cron表达式">
            {config.cronExpression || '-'}
          </Descriptions.Item>
          <Descriptions.Item label="上次同步">
            {config.lastSyncAt || '从未同步'}
          </Descriptions.Item>
        </Descriptions>
      </Card>

      {/* 手动同步 */}
      <Card title="手动同步" style={{ marginBottom: 24 }}>
        <Paragraph type="secondary">
          立即执行一次同步，比对最新通讯录与腾讯会议现有数据的差异
        </Paragraph>
        <Button
          type="primary"
          icon={<SyncOutlined spin={syncing} />}
          onClick={handleManualSync}
          loading={syncing}
        >
          立即同步
        </Button>
      </Card>

      {/* 同步结果 */}
      {syncResult && (
        <Card title="同步结果" style={{ marginBottom: 24 }}>
          <Descriptions column={3}>
            <Descriptions.Item label="新增部门">{syncResult.addedDepartments}</Descriptions.Item>
            <Descriptions.Item label="新增人员">{syncResult.addedUsers}</Descriptions.Item>
            <Descriptions.Item label="更新部门">{syncResult.updatedDepartments}</Descriptions.Item>
            <Descriptions.Item label="更新人员">{syncResult.updatedUsers}</Descriptions.Item>
            <Descriptions.Item label="删除部门">{syncResult.deletedDepartments}</Descriptions.Item>
            <Descriptions.Item label="删除人员">{syncResult.deletedUsers}</Descriptions.Item>
          </Descriptions>

          {syncResult.failedItems && syncResult.failedItems.length > 0 && (
            <>
              <Alert
                type="warning"
                message={`${syncResult.failedItems.length} 项操作失败`}
                style={{ marginTop: 16, marginBottom: 16 }}
              />
              <Table
                dataSource={syncResult.failedItems.map((item: any, i: number) => ({ ...item, key: i }))}
                columns={resultColumns}
                size="small"
                pagination={false}
              />
            </>
          )}
        </Card>
      )}
    </div>
  );
};

export default SyncPage;
