import React, { useState, useEffect } from 'react';
import {
  Form,
  Input,
  Button,
  Card,
  Typography,
  message,
  Space,
  Steps,
  Alert,
  Collapse,
  Divider,
  Tag,
  Tooltip,
  Spin,
} from 'antd';
import {
  LockOutlined,
  SafetyCertificateOutlined,
  LinkOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  QuestionCircleOutlined,
  CopyOutlined,
  BankOutlined,
  AppstoreOutlined,
  KeyOutlined,
  LogoutOutlined,
} from '@ant-design/icons';
import axios from 'axios';

const { Title, Text, Paragraph } = Typography;
const { Panel } = Collapse;

interface AuthFormValues {
  corpId: string;
  secret: string;
}

interface AuthStatus {
  authenticated: boolean;
  message: string;
  expiresAt?: string;
}

const AuthPage: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [form] = Form.useForm<AuthFormValues>();

  // 页面加载时检查认证状态
  useEffect(() => {
    checkAuthStatus();
  }, []);

  const checkAuthStatus = async () => {
    setCheckingStatus(true);
    try {
      const response = await axios.get('/api/auth/status');
      if (response.data.success) {
        setAuthStatus({
          authenticated: response.data.authenticated,
          message: response.data.message,
          expiresAt: response.data.expiresAt,
        });
      }
    } catch {
      setAuthStatus(null);
    } finally {
      setCheckingStatus(false);
    }
  };

  const onFinish = async (values: AuthFormValues) => {
    setLoading(true);
    try {
      const response = await axios.post('/api/auth/login', {
        corpId: values.corpId.trim(),
        secret: values.secret.trim(),
      });

      if (response.data.success) {
        message.success('🎉 认证成功！凭证已加密保存，下次无需重新输入');
        setAuthStatus({ authenticated: true, message: '已认证' });
        setTimeout(() => {
          window.location.href = '/dashboard';
        }, 1500);
      } else {
        message.error(response.data.message || '认证失败，请检查凭证是否正确');
      }
    } catch (error: any) {
      const errMsg = error.response?.data?.message || error.message;
      if (errMsg.includes('401') || errMsg.includes('认证失败')) {
        message.error('凭证无效，请检查企业ID和应用密钥是否正确');
      } else {
        message.error('认证请求失败: ' + errMsg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await axios.post('/api/auth/logout');
      message.success('已退出登录');
      setAuthStatus({ authenticated: false, message: '未认证' });
    } catch {
      message.error('退出失败');
    }
  };

  // 已认证状态的展示
  if (checkingStatus) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
        <Spin size="large" tip="检查认证状态..." />
      </div>
    );
  }

  if (authStatus?.authenticated) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
        <Card style={{ width: 520 }}>
          <Space direction="vertical" style={{ width: '100%', textAlign: 'center' }} size="large">
            <CheckCircleOutlined style={{ fontSize: 64, color: '#52c41a' }} />
            <Title level={3} style={{ margin: 0 }}>已认证</Title>
            <Text type="secondary">
              腾讯会议API凭证有效
              {authStatus.expiresAt && (
                <>，Token过期时间：{new Date(authStatus.expiresAt).toLocaleString()}</>
              )}
            </Text>
            <Space>
              <Button type="primary" size="large" href="/dashboard">
                进入控制台
              </Button>
              <Button danger icon={<LogoutOutlined />} onClick={handleLogout}>
                退出登录
              </Button>
            </Space>
          </Space>
        </Card>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '40px 16px', minHeight: '80vh' }}>
      <div style={{ width: '100%', maxWidth: 640 }}>
        {/* 认证表单卡片 */}
        <Card>
          <Space direction="vertical" style={{ width: '100%', textAlign: 'center', marginBottom: 24 }}>
            <SafetyCertificateOutlined style={{ fontSize: 48, color: '#1677ff' }} />
            <Title level={3} style={{ margin: 0 }}>腾讯会议 API 认证</Title>
            <Text type="secondary">请输入企业凭证以获取API访问权限，凭证将加密保存</Text>
          </Space>

          <Form form={form} name="auth" onFinish={onFinish} layout="vertical" size="large">
            <Form.Item
              name="corpId"
              label={
                <Space>
                  <BankOutlined />
                  <span>企业ID (CorpId)</span>
                  <Tooltip title="在腾讯会议企业管理后台 → 企业信息页面获取">
                    <QuestionCircleOutlined style={{ color: '#999' }} />
                  </Tooltip>
                </Space>
              }
              rules={[
                { required: true, message: '请输入企业ID' },
                { pattern: /^\S+$/, message: '企业ID不能包含空格' },
              ]}
            >
              <Input placeholder="请输入腾讯会议企业CorpId" allowClear />
            </Form.Item>

            <Form.Item
              name="secret"
              label={
                <Space>
                  <KeyOutlined />
                  <span>应用密钥 (Secret)</span>
                  <Tooltip title="在腾讯会议企业管理后台 → 自建应用详情页获取">
                    <QuestionCircleOutlined style={{ color: '#999' }} />
                  </Tooltip>
                </Space>
              }
              rules={[
                { required: true, message: '请输入应用密钥' },
                { min: 8, message: '应用密钥长度不能少于8位' },
              ]}
            >
              <Input.Password
                prefix={<LockOutlined />}
                placeholder="请输入腾讯会议应用Secret"
              />
            </Form.Item>

            <Form.Item>
              <Button type="primary" htmlType="submit" loading={loading} block icon={<SafetyCertificateOutlined />}>
                验证并保存凭证
              </Button>
            </Form.Item>

            <Alert
              message="凭证安全说明"
              description="您的凭证将使用 AES-256 加密后存储在服务端，不会以明文形式保存。认证成功后无需再次输入。"
              type="info"
              showIcon
              style={{ marginBottom: 0 }}
            />
          </Form>
        </Card>

        {/* 获取凭证引导 */}
        <Card
          style={{ marginTop: 16 }}
          title={
            <Space>
              <QuestionCircleOutlined />
              <span>如何获取凭证？</span>
              <Tag color="blue">仅需3步</Tag>
            </Space>
          }
          extra={
            <Button type="link" onClick={() => setShowGuide(!showGuide)}>
              {showGuide ? '收起' : '展开'}
            </Button>
          }
        >
          {!showGuide ? (
            <Text type="secondary">
              点击"展开"查看详细的凭证获取步骤。需要腾讯会议企业管理员权限。
            </Text>
          ) : (
            <Space direction="vertical" style={{ width: '100%' }} size="large">
              <Steps
                direction="vertical"
                current={-1}
                items={[
                  {
                    title: (
                      <Space>
                        <Text strong>获取企业ID</Text>
                        <Tag color="green">Step 1</Tag>
                      </Space>
                    ),
                    description: (
                      <Space direction="vertical" style={{ paddingTop: 8 }}>
                        <Paragraph style={{ margin: 0 }}>
                          登录腾讯会议企业管理后台，进入「企业信息」页面，复制页面上显示的<Text strong>企业ID</Text>。
                        </Paragraph>
                        <Button
                          type="primary"
                          ghost
                          icon={<LinkOutlined />}
                          href="https://meeting.tencent.com/marketplace/corp-info"
                          target="_blank"
                        >
                          打开企业信息页面
                        </Button>
                      </Space>
                    ),
                    icon: <BankOutlined />,
                  },
                  {
                    title: (
                      <Space>
                        <Text strong>创建或查看自建应用</Text>
                        <Tag color="green">Step 2</Tag>
                      </Space>
                    ),
                    description: (
                      <Space direction="vertical" style={{ paddingTop: 8 }}>
                        <Paragraph style={{ margin: 0 }}>
                          进入「应用管理」→「自建应用」页面。如果还没有应用，点击「创建应用」，
                          填写应用名称（如"通讯录同步工具"），并勾选<Text strong>通讯录管理</Text>和<Text strong>用户管理</Text>权限。
                        </Paragraph>
                        <Button
                          type="primary"
                          ghost
                          icon={<LinkOutlined />}
                          href="https://meeting.tencent.com/marketplace/app-manage"
                          target="_blank"
                        >
                          打开应用管理页面
                        </Button>
                      </Space>
                    ),
                    icon: <AppstoreOutlined />,
                  },
                  {
                    title: (
                      <Space>
                        <Text strong>复制应用密钥</Text>
                        <Tag color="green">Step 3</Tag>
                      </Space>
                    ),
                    description: (
                      <Space direction="vertical" style={{ paddingTop: 8 }}>
                        <Paragraph style={{ margin: 0 }}>
                          在自建应用详情页中，找到<Text strong>SecretId</Text>和<Text strong>SecretKey</Text>，
                          点击复制按钮获取密钥。将密钥粘贴到上方的「应用密钥」输入框中。
                        </Paragraph>
                        <Alert
                          message="密钥只在创建时显示一次，请妥善保管。如果遗失，需要重新生成。"
                          type="warning"
                          showIcon
                          style={{ marginTop: 4 }}
                        />
                      </Space>
                    ),
                    icon: <CopyOutlined />,
                  },
                ]}
              />

              <Alert
                message="权限要求"
                description={
                  <ul style={{ margin: '4px 0', paddingLeft: 20 }}>
                    <li>需要<Text strong>腾讯会议企业管理员</Text>权限才能访问管理后台</li>
                    <li>如果您不是管理员，请联系贵公司的IT管理员协助获取凭证</li>
                    <li>自建应用需要勾选「通讯录管理」和「用户管理」API权限</li>
                  </ul>
                }
                type="info"
                showIcon
                icon={<ExclamationCircleOutlined />}
              />
            </Space>
          )}
        </Card>

        {/* 常见问题 FAQ */}
        <Card style={{ marginTop: 16 }} title={<Space><QuestionCircleOutlined /><span>常见问题</span></Space>}>
          <Collapse ghost>
            <Panel header="我不是企业管理员，怎么办？" key="1">
              <Paragraph>
                通讯录管理API需要企业管理员权限。请联系贵公司的腾讯会议管理员，让他们在管理后台创建自建应用并提供凭证给您。
                管理员可以在「应用管理」中创建一个专门用于通讯录同步的应用，并将凭证安全地分享给您。
              </Paragraph>
            </Panel>
            <Panel header="企业ID和应用密钥有什么区别？" key="2">
              <Paragraph>
                <Text strong>企业ID (CorpId)</Text>：标识您的企业账户，在「企业信息」页面获取，每个企业唯一。
              </Paragraph>
              <Paragraph>
                <Text strong>应用密钥 (Secret)</Text>：自建应用的访问密钥，用于API认证。每个自建应用有独立的密钥。
              </Paragraph>
            </Panel>
            <Panel header="凭证会被安全存储吗？" key="3">
              <Paragraph>
                是的。您的凭证在服务端使用 AES-256 加密算法加密后存储，不会以明文形式保存在任何地方。
                认证成功后，系统会自动管理Token的获取和刷新，您无需再次输入凭证。
              </Paragraph>
            </Panel>
            <Panel header="认证失败怎么办？" key="4">
              <Paragraph>
                请检查以下几点：
              </Paragraph>
              <ul>
                <li>确认企业ID是否正确（注意不要有多余的空格）</li>
                <li>确认应用密钥是否完整复制（密钥通常较长）</li>
                <li>确认自建应用是否已启用，且勾选了通讯录管理权限</li>
                <li>如果密钥已过期或被重置，请在管理后台重新生成</li>
              </ul>
            </Panel>
            <Panel header="Token过期了怎么办？" key="5">
              <Paragraph>
                系统会自动刷新Token，通常无需手动操作。如果Token刷新失败（例如密钥被重置），
                系统会提示您重新输入凭证。您只需在此页面重新输入最新的凭证即可。
              </Paragraph>
            </Panel>
          </Collapse>
        </Card>
      </div>
    </div>
  );
};

export default AuthPage;
