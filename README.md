# 📚 ScholarSip

> 开源的个人学术论文管理工具，支持论文收藏、分类、笔记，以及基于关注领域的每日 AI 论文推荐。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-14-black)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)](https://www.typescriptlang.org)
[![Python](https://img.shields.io/badge/Python-3.11-green)](https://python.org)

<!--
  TODO: Add a screenshot or GIF here.
  Example:
  ![PaperTrail Dashboard](docs/images/dashboard.png)
-->

## ✨ 功能

- **论文管理** — 通过 arXiv URL 一键导入，或手动录入任意论文
- **阅读状态** — 标记"想读 / 在读 / 已读"，支持 1-5 星评分
- **笔记 & 标签** — 为每篇论文添加个人笔记和自定义标签
- **每日推荐** — 设置关注领域（arXiv 分类 + 关键词），每天自动推荐最新相关论文
- **邮件通知** — 可选每日推荐摘要邮件（通过 Resend 发送）
- **OAuth 登录** — 支持 GitHub 和 Google 账号一键登录

## 🛠 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | Next.js 14 (App Router), TypeScript, Tailwind CSS, shadcn/ui |
| 后端 | Next.js API Routes, NextAuth.js v5 |
| 数据库 | PostgreSQL (Supabase), Prisma ORM |
| 推荐引擎 | Python 3.11, FastAPI, scikit-learn (TF-IDF) |
| 论文数据源 | arXiv API |
| 邮件 | Resend（可选）|
| 部署 | Vercel（前端）+ Railway / Render（推荐服务）|

## 🚀 一键部署到 Vercel

> 需要提前准备好 Supabase 数据库和 OAuth 应用，详见下方步骤。

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fqi722222%2FScholarSip&root=apps%2Fweb&env=DATABASE_URL,DIRECT_URL,NEXTAUTH_URL,NEXTAUTH_SECRET,GITHUB_ID,GITHUB_SECRET,GOOGLE_CLIENT_ID,GOOGLE_CLIENT_SECRET,RECOMMENDER_SERVICE_URL,RECOMMENDER_API_KEY,CRON_SECRET&envDescription=See%20.env.example%20for%20descriptions&envLink=https%3A%2F%2Fgithub.com%2Fqi722222%2FScholarSip%2Fblob%2Fmain%2F.env.example&project-name=scholarsip&repository-name=ScholarSip)

### 部署前准备

#### 1. Supabase 数据库

1. 前往 [supabase.com](https://supabase.com) 创建免费项目
2. 进入 **Project Settings → Database → Connection string**，切换到对应模式复制连接串：
   - `DATABASE_URL`：选择 **Transaction** 模式（端口 `6543`），末尾拼接参数：
     ```
     ?pgbouncer=true&connection_limit=1&schema=public
     ```
     > `connection_limit=1` 在 Vercel serverless 环境下必填，防止连接数超限。
   - `DIRECT_URL`：选择 **Direct connection** 模式（端口 `5432`），末尾拼接 `?schema=public`

#### 2. GitHub OAuth App

1. 前往 [github.com/settings/developers](https://github.com/settings/developers) → **New OAuth App**
2. **Homepage URL**：你的 Vercel 部署域名，例如 `https://papertrail.vercel.app`
3. **Callback URL**：`https://your-domain.vercel.app/api/auth/callback/github`
4. 复制 **Client ID** 和 **Client Secret**

#### 3. Google OAuth

1. 前往 [console.cloud.google.com](https://console.cloud.google.com) → **APIs & Services → Credentials**
2. 创建 **OAuth 2.0 Client ID**（类型选 Web application）
3. **Authorized redirect URIs** 添加：`https://your-domain.vercel.app/api/auth/callback/google`
4. 复制 **Client ID** 和 **Client Secret**

#### 4. 运行数据库迁移

Vercel 部署成功后，本地运行一次迁移将 Prisma schema 同步到 Supabase：

```bash
cd apps/web
DATABASE_URL="your-supabase-url" DIRECT_URL="your-direct-url" pnpm db:migrate
```

### 部署推荐服务（Railway）

推荐服务是一个独立的 Python FastAPI 应用，需单独部署：

1. 前往 [railway.app](https://railway.app) 创建新项目，连接本仓库
2. 设置 **Root Directory** 为 `apps/recommender`
3. Railway 会自动检测 `Procfile` 并启动服务
4. 在 Railway 的环境变量中设置：
   ```
   RECOMMENDER_API_KEY=<随机密钥，与 Vercel 侧保持一致>
   ```
5. 将 Railway 分配的公网 URL 填入 Vercel 的 `RECOMMENDER_SERVICE_URL` 环境变量

**Render 同样支持**：创建 Web Service，Root Directory 设为 `apps/recommender`，`Procfile` 会被自动识别。

## 💻 本地开发

### 前置依赖

- [Node.js 20+](https://nodejs.org)
- [pnpm 9+](https://pnpm.io)
- [Python 3.11+](https://python.org)
- PostgreSQL（推荐使用 Supabase 免费层，或本地 `docker run -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres`）

### 启动步骤

```bash
# 1. 克隆仓库
git clone https://github.com/qi722222/ScholarSip.git
cd ScholarSip

# 2. 安装 Node.js 依赖
pnpm install

# 3. 配置环境变量
cp .env.example apps/web/.env
# 编辑 apps/web/.env，填入真实的数据库连接和 OAuth 密钥

# 4. 推送数据库 schema
pnpm --filter web db:push

# 5. 启动 Next.js 开发服务器
pnpm --filter web dev
```

在另一个终端启动推荐服务：

```bash
cd apps/recommender
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
# 服务运行在 http://localhost:8000
```

### 常用命令

```bash
pnpm --filter web dev            # 启动前端开发服务器
pnpm --filter web build          # 构建生产版本
pnpm --filter web lint           # ESLint 检查
pnpm --filter web test           # 运行前端测试
pnpm --filter web db:studio      # 打开 Prisma Studio（可视化数据库）
pnpm --filter web db:migrate     # 运行数据库迁移

cd apps/recommender
pytest                           # 运行 Python 单元测试
```

## 🔧 环境变量

在 `apps/web/.env`（本地）或 Vercel 环境变量面板（生产）中配置以下变量：

| 变量 | 必填 | 说明 |
|------|------|------|
| `DATABASE_URL` | ✅ | Supabase Transaction Pooler 连接串（含 `?pgbouncer=true`）|
| `DIRECT_URL` | ✅ | Supabase Direct Connection 连接串（Prisma migrate 用）|
| `NEXTAUTH_SECRET` | ✅ | 随机密钥，运行 `openssl rand -hex 32` 生成 |
| `NEXTAUTH_URL` | ✅ | 应用公网 URL（本地为 `http://localhost:3000`）|
| `GITHUB_ID` | ✅ | GitHub OAuth App Client ID |
| `GITHUB_SECRET` | ✅ | GitHub OAuth App Client Secret |
| `GOOGLE_CLIENT_ID` | ✅ | Google OAuth Client ID |
| `GOOGLE_CLIENT_SECRET` | ✅ | Google OAuth Client Secret |
| `RECOMMENDER_SERVICE_URL` | ✅ | Python 推荐服务地址（如 `https://xxx.railway.app`）|
| `RECOMMENDER_API_KEY` | ✅ | 推荐服务 Bearer Token，与推荐服务侧保持一致 |
| `CRON_SECRET` | ✅ | Cron 接口鉴权密钥，运行 `openssl rand -hex 32` 生成 |
| `NEXT_PUBLIC_APP_URL` | ✅ | 应用公网 URL（用于邮件链接）|
| `RESEND_API_KEY` | ⬜ | Resend API Key，留空则禁用邮件通知 |
| `EMAIL_FROM` | ⬜ | 发件人地址，如 `PaperTrail <noreply@yourdomain.com>` |
| `ARXIV_USER_AGENT` | ⬜ | arXiv 请求 User-Agent，建议填写邮箱 |

完整说明见 [`.env.example`](.env.example)。

## 📁 项目结构

```
papertrail/
├── apps/
│   ├── web/                  # Next.js 主应用
│   │   ├── app/              # App Router 页面
│   │   │   ├── (auth)/       # 登录页
│   │   │   ├── dashboard/    # 论文列表仪表盘
│   │   │   ├── papers/       # 论文详情 & 添加
│   │   │   ├── recommend/    # 每日推荐
│   │   │   ├── settings/     # 关注领域设置
│   │   │   └── api/          # API Routes & Cron
│   │   ├── components/       # React 组件
│   │   ├── lib/              # 工具函数
│   │   ├── prisma/           # Schema & 迁移文件
│   │   └── vercel.json       # Vercel Cron 配置
│   └── recommender/          # Python 推荐微服务
│       ├── main.py           # FastAPI 入口
│       ├── fetch_papers.py   # arXiv 论文抓取
│       ├── rank.py           # TF-IDF 排序算法
│       ├── Procfile          # Railway / Render 启动命令
│       ├── runtime.txt       # Python 版本声明
│       └── requirements.txt
├── packages/
│   └── shared/               # 共享 TypeScript 类型
├── .env.example              # 环境变量模板
├── CONTRIBUTING.md
└── LICENSE
```

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！详见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 📄 许可证

[MIT](LICENSE) © PaperTrail Contributors
