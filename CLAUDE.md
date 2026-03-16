# PaperTrail — 论文追踪与每日推荐系统

开源的个人论文管理工具，支持论文记录、分类、笔记，以及按用户指定领域每日推荐 1 篇相关论文。

## 技术栈

- **前端**: Next.js 14+ (App Router), TypeScript, Tailwind CSS, shadcn/ui
- **后端**: Next.js API Routes + Server Actions
- **数据库**: PostgreSQL (via Supabase), Prisma ORM
- **认证**: NextAuth.js (GitHub + Google OAuth)
- **论文数据源**: arXiv API, Semantic Scholar API
- **推荐引擎**: Python microservice (FastAPI), 基于 TF-IDF / sentence-transformers 做相关度排序
- **定时任务**: Cron job (Vercel Cron / GitHub Actions)
- **部署**: Vercel (前端) + Railway 或 Fly.io (Python 推荐服务)

## 项目结构

```
papertrail/
├── apps/
│   ├── web/                  # Next.js 主应用
│   │   ├── app/              # App Router 页面
│   │   │   ├── (auth)/       # 登录注册页
│   │   │   ├── dashboard/    # 用户仪表盘
│   │   │   ├── papers/       # 论文列表、详情、添加
│   │   │   ├── recommend/    # 每日推荐页
│   │   │   └── api/          # API Routes
│   │   ├── components/       # React 组件
│   │   ├── lib/              # 工具函数
│   │   └── prisma/           # Prisma schema & migrations
│   └── recommender/          # Python 推荐微服务
│       ├── main.py           # FastAPI 入口
│       ├── fetch_papers.py   # arXiv/Semantic Scholar 抓取
│       ├── rank.py           # 相关度排序算法
│       └── requirements.txt
├── packages/
│   └── shared/               # 共享类型、常量
├── docker-compose.yml
├── .env.example
├── CLAUDE.md
└── README.md
```

## 代码风格

- TypeScript strict mode，禁止使用 `any`
- 使用 named exports，不用 default exports（页面组件除外）
- React 组件使用函数式 + hooks，不用 class 组件
- CSS 只用 Tailwind utility classes，不写自定义 CSS 文件
- Python 代码遵循 PEP 8，使用 type hints
- 所有用户可见的文本支持 i18n（中英文）

## 常用命令

- `pnpm dev`: 启动 Next.js 开发服务器
- `pnpm build`: 构建生产版本
- `pnpm lint`: 运行 ESLint
- `pnpm test`: 运行 Vitest 测试
- `pnpm db:push`: 推送 Prisma schema 到数据库
- `pnpm db:migrate`: 运行数据库迁移
- `pnpm db:studio`: 打开 Prisma Studio
- `cd apps/recommender && pip install -r requirements.txt`: 安装 Python 依赖
- `cd apps/recommender && uvicorn main:app --reload`: 启动推荐服务

## 数据库设计要点

- User: id, email, name, avatar, createdAt
- Paper: id, title, authors, abstract, arxivId, url, publishedAt
- UserPaper: userId, paperId, status (want_read/reading/read), rating, notes, tags, addedAt
- Topic: id, userId, name, arxivCategory, keywords（用户指定的关注领域）
- Recommendation: id, userId, paperId, topicId, score, recommendedAt, isRead

## 重要约定

- IMPORTANT: 每次修改数据库 schema 后必须运行 `pnpm db:migrate`
- IMPORTANT: 所有 API 路由必须做认证检查
- IMPORTANT: 环境变量绝不提交到 git，使用 .env.example 做模板
- 论文数据从 arXiv 抓取时要遵守 rate limit（3 秒间隔）
- 推荐算法每天凌晨 UTC 0:00 运行一次
- 前端所有页面必须支持移动端响应式
- Git commit 使用 Conventional Commits 格式（feat/fix/docs/refactor）

## 开源相关

- 开源协议: MIT
- README 要包含：项目介绍、截图/GIF、快速开始、本地开发、部署指南、贡献指南
- 提供 docker-compose.yml 一键启动全部服务
- 所有配置项都通过环境变量注入，不硬编码
