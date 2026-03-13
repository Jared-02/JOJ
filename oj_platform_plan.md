# Geek OJ 平台架构与实现计划

## 1. 项目概述
本项目旨在构建一个面向开发者的极客在线评测平台（Geek OJ）。平台不仅支持传统的算法代码评测（C/C++/Python/Java），还支持工程实践类任务的自动化验证（例如：验证特定规范的 GitHub Commit）。
项目采用自托管全栈架构，以极低成本部署在个人云服务器上，同时保持类似纯前端的极佳开发体验。

## 2. 技术栈选型 (自托管 T3 变体)
- **核心框架:** Next.js (App Router) - 提供 React 前端页面与 Serverless 风格的 API 路由。
- **UI 组件库:** Tailwind CSS + shadcn/ui - 构建现代、极客风格的界面。
- **身份认证:** Auth.js (NextAuth) - 纯前端/Node.js 方案，直接集成 GitHub OAuth。
- **数据库:** PostgreSQL (运行于 Docker) - 关系型数据持久化。
- **ORM:** Prisma - 类型安全的数据库操作，极大提升全栈开发体验。
- **代码沙箱:** Judge0 (运行于 Docker) - 开源的高性能多语言代码评测引擎。
- **部署方案:** Docker Compose - 一键编排前端、数据库和判题服务。

## 3. 系统架构设计

### 3.1 总体架构图
```text
[ 互联网用户 ]
      │ (HTTPS)
      ▼
[ Nginx 反向代理 ] ──(可选，用于配置 SSL 和域名)──┐
      │                                       │
      ▼                                       ▼
┌──────────────────────────────────────────────────────────┐
│ 云服务器 (VPS) - Docker Compose 编排网络                   │
│                                                          │
│  ┌─────────────────┐       ┌──────────────────────────┐  │
│  │                 │       │                          │  │
│  │ Next.js 容器    │◄─────►│ PostgreSQL 容器 (数据层) │  │
│  │ (前端 SSR + API)│ Prisma│                          │  │
│  │                 │       └──────────────────────────┘  │
│  └──────┬───┬──────┘                                     │
│         │   │                                            │
│   HTTP  │   │ HTTP API (Fetch)                           │
│ Judge0  │   │                                            │
│   API   │   └─────────────────────┐                      │
│         ▼                         ▼                      │
│  ┌─────────────────┐       ┌──────────────────────────┐  │
│  │                 │       │                          │  │
│  │ Judge0 容器组   │       │ GitHub REST/GraphQL API  │  │
│  │ (安全隔离沙箱)  │       │ (外部服务，用于 Git 校验)│  │
│  │                 │       │                          │  │
│  └─────────────────┘       └──────────────────────────┘  │
└──────────────────────────────────────────────────────────┘
```

### 3.2 数据库模型设计 (Prisma Schema)
```prisma
model User {
  id            String    @id @default(cuid())
  githubId      String    @unique // GitHub 用户唯一 ID
  username      String    @unique // GitHub 用户名
  avatarUrl     String?
  role          String    @default("USER")
  submissions   Submission[]
  completions   TaskCompletion[]
}

model TaskCompletion {
  id        String   @id @default(cuid())
  userId    String
  taskId    String   // 任务的字符串 ID，如 "github-verified-commit-01"
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id])

  @@unique([userId, taskId]) // 核心：保证同一用户同一任务只记录一次成功
}

model Submission {
  id           String   @id @default(cuid())
  userId       String
  taskId       String
  status       String   // "AC" (通过), "WA" (答案错误), "CE" (编译错误), "RE" (运行错误) 等
  submitData   String   // 提交的代码原文或 URL
  language     String?  // 代码语言（如果是代码题）
  errorMessage String?  // 错误提示（未通过的测评点）
  createdAt    DateTime @default(now())
  user         User     @relation(fields: [userId], references: [id])
}
```

## 4. 核心业务流程

### 4.1 任务定义机制 (基于文件系统)
为方便维护，不将题目详情存入数据库，而是作为 JSON/MD 存放在代码库 `src/content/tasks/` 下。
```json
// github-verified-commit-01.json
{
  "id": "github-verified-commit-01",
  "title": "完成一次 Verified GitHub Commit",
  "type": "github_check",
  "description": "任务要求：...",
  "config": {
    "requiredSignature": true,
    "emailRegex": ".*@users.noreply.github.com",
    "messageTemplate": "SHA256({{date}}-{{username}})"
  }
}
```

### 4.2 评测网关设计 (API Route: `/api/judge`)
Next.js 接收到提交后，根据任务 `type` 分支处理：
- **分支 A (type: `code`)**:
  1. 组装代码和隐藏测试用例。
  2. 发送 POST 请求给内网的 Judge0 容器。
  3. 轮询/接收 Judge0 结果。
  4. 比对标准输出 (stdout)。如果不匹配，提取错误信息返回。
- **分支 B (type: `github_check`)**:
  1. 解析用户提交的 Git URL / Hash。
  2. 使用服务器的 GitHub Token 调用 GitHub API 取回 Commit 详情。
  3. 按照 JSON 里的 `config` 校验 signature、email 和 message。
  4. 生成通过或失败的具体 Hint 返回。

## 5. 阶段实施步骤

### Phase 1: 基础设施搭建 (第 1 天)
1. 在本地使用 `npx create-next-app@latest oj-platform` 初始化项目。
2. 安装 Tailwind CSS 和 shadcn/ui 组件库。
3. 在云服务器上安装 Docker 与 Docker Compose。
4. 编写 `docker-compose.yml`，配置 PostgreSQL 和 Judge0，并在服务器上启动。

### Phase 2: 数据库与认证集成 (第 2-3 天)
1. 在项目中安装 Prisma (`npm i prisma --save-dev`, `npx prisma init`)。
2. 按照 3.2 节配置 `schema.prisma` 并执行 `npx prisma db push` 初始化本地数据库。
3. 在 GitHub 注册 OAuth App 获取 Client ID 和 Secret。
4. 安装配置 `next-auth`，实现 GitHub 登录功能，并将用户信息自动写入 Prisma `User` 表。

### Phase 3: 判题核心网关开发 (第 4-6 天)
1. 建立静态任务库 `src/content/tasks`，设计第一个 GitHub Commit 验证任务和一个基础算法题。
2. 开发 `/api/judge` 接口。
3. 编写 Judge0 API 封装库，实现与本地沙箱的通信。
4. 编写 GitHub API 校验逻辑，实现签名、邮箱和 commit message 验证规则。
5. 在接口中加入 Prisma 逻辑：评测通过后尝试写入 `TaskCompletion` 表（利用 `@@unique` 自动防重）。

### Phase 4: 前端页面与交互打磨 (第 7-8 天)
1. 开发首页：展示任务列表、当前在线统计（读取 `TaskCompletion` 视图）。
2. 开发任务详情页：
   - MDX/Markdown 渲染任务要求。
   - 包含代码编辑器组件 (推荐使用 `@monaco-editor/react`)。
   - 提交按钮与 Loading 状态。
3. 开发结果反馈面板：处理 API 返回的 `errorMessage`，优雅展示“未通过的测评点”。
4. 开发个人中心：查看自己的历史提交记录和已点亮的任务徽章。

### Phase 5: 生产环境部署 (第 9 天)
1. 更新云服务器的 `docker-compose.yml`，加入 Next.js 的生产环境构建镜像。
2. 配置环境变量 `.env.production` (数据库密码、NextAuth 密钥、GitHub Secret)。
3. 配置 Nginx 域名绑定与 Let's Encrypt HTTPS 证书。
4. 启动服务，全链路测试。
