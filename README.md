# QQMeetingHAB — 腾讯会议通讯录自动导入系统

基于 BS 架构的 Web 应用，将 Excel/CSV 格式通讯录自动转换并导入腾讯会议，支持批量创建部门和人员、实时进度追踪、定时增量同步。

## 功能特性

- 📤 **通讯录上传**：支持 Excel (.xlsx/.xls) 和 CSV 格式文件拖拽上传
- 🔄 **智能映射**：自动推断通讯录列与腾讯会议字段的映射关系，支持手动调整
- 🏢 **自动创建**：按部门层级自动创建部门和人员，失败自动跳过并记录
- 📊 **实时进度**：WebSocket 实时推送创建进度，可视化展示每个部门/人员的状态
- ⏰ **定时同步**：支持每天/每周/每月定时增量同步，自动检测新增、变更和删除
- 🔁 **重试机制**：指数退避重试策略，支持一键重试失败项
- 🔐 **安全认证**：Token 加密存储，自动刷新，过期重新授权

## 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | React 18 + TypeScript + Vite + Ant Design 5 |
| 后端 | Node.js + Express + TypeScript |
| 实时通信 | WebSocket (ws) |
| 文件解析 | xlsx + papaparse |
| 定时任务 | node-cron |
| 部署 | Docker + docker-compose |

## 项目结构

```
QQMeetingHAB/
├── packages/
│   ├── frontend/          # 前端应用
│   │   ├── src/
│   │   │   ├── components/  # 公共组件
│   │   │   ├── pages/       # 页面组件
│   │   │   ├── App.tsx      # 路由配置
│   │   │   └── main.tsx     # 入口文件
│   │   ├── vite.config.ts
│   │   └── package.json
│   └── backend/           # 后端服务
│       ├── src/
│       │   ├── modules/     # 业务模块
│       │   │   ├── auth/      # 认证模块
│       │   │   ├── upload/    # 上传模块
│       │   │   ├── mapping/   # 映射模块
│       │   │   ├── convert/   # 转换模块
│       │   │   ├── create/    # 创建模块
│       │   │   ├── progress/  # 进度模块
│       │   │   └── sync/      # 同步模块
│       │   ├── services/    # 服务层
│       │   ├── utils/       # 工具函数
│       │   └── index.ts     # 入口文件
│       ├── tsconfig.json
│       └── package.json
├── .env.example           # 环境变量模板
├── Dockerfile
├── docker-compose.yml
└── package.json           # Monorepo 根配置
```

## 快速开始

### 1. 环境要求

- Node.js >= 18
- npm >= 9

### 2. 安装依赖

```bash
npm install
```

### 3. 配置环境变量

```bash
cp .env.example .env
# 编辑 .env 文件，填入腾讯会议 API 凭证
```

需要配置的关键变量：
- `TENCENT_MEETING_CORP_ID` — 腾讯会议企业 CorpId
- `TENCENT_MEETING_SECRET` — 腾讯会议应用 Secret
- `ENCRYPTION_KEY` — Token 加密密钥（32位字符串）

### 4. 启动开发服务

```bash
npm run dev
```

前端访问：http://localhost:5173
后端 API：http://localhost:3000/api

### 5. 构建生产版本

```bash
npm run build
```

### 6. Docker 部署

```bash
docker-compose up -d
```

## 使用流程

1. **认证** → 输入腾讯会议企业 CorpId 和 Secret
2. **上传** → 上传 Excel/CSV 格式通讯录文件
3. **映射** → 确认或调整字段映射关系
4. **创建** → 一键开始创建，实时查看进度
5. **同步** → 设置定时同步周期，保持通讯录一致

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/login` | 企业凭证认证 |
| GET | `/api/auth/status` | 检查认证状态 |
| POST | `/api/upload` | 上传通讯录文件 |
| GET | `/api/upload/template` | 下载通讯录模板 |
| POST | `/api/mapping/auto` | 自动推断映射 |
| POST | `/api/mapping/save` | 保存映射配置 |
| POST | `/api/convert/preview` | 预览转换结果 |
| POST | `/api/create/start` | 开始创建任务 |
| GET | `/api/create/status/:taskId` | 查询任务进度 |
| POST | `/api/create/retry/:taskId` | 重试失败项 |
| POST | `/api/sync/config` | 保存同步配置 |
| POST | `/api/sync/execute` | 手动触发同步 |
| GET | `/api/health` | 健康检查 |

## 腾讯会议 API 参考

- [创建用户](https://cloud.tencent.com/document/product/1095/43675)
- [删除用户](https://cloud.tencent.com/document/product/1095/93436)
- [更新用户](https://cloud.tencent.com/document/product/1095/93441)
- [创建部门](https://cloud.tencent.com/document/product/1095/60794)
- [更新部门](https://cloud.tencent.com/document/product/1095/60805)
- [删除部门](https://cloud.tencent.com/document/product/1095/60806)
