# ScholarSip 项目技术栈总结

> 本文档详细梳理了 ScholarSip 项目中用到的所有核心技术，说明每项技术的作用、在项目中扮演的角色，以及通过这个项目实际掌握的能力。适合用于个人简历、作品集或面试准备。

---

## 目录

1. [项目概述](#1-项目概述)
2. [前端技术](#2-前端技术)
3. [后端技术](#3-后端技术)
4. [数据库与 ORM](#4-数据库与-orm)
5. [认证与安全](#5-认证与安全)
6. [外部 API 集成](#6-外部-api-集成)
7. [AI 多模型接入](#7-ai-多模型接入)
8. [部署与运维](#8-部署与运维)
9. [开发工具链](#9-开发工具链)
10. [架构设计能力](#10-架构设计能力)
11. [简历可用的技能关键词](#11-简历可用的技能关键词)

---

## 1. 项目概述

ScholarSip 是一个全栈论文管理与智能推荐平台，支持：

- 论文 CRUD 管理（添加、阅读状态标记、笔记、标签）
- 基于用户关注领域的每日三类论文推荐（经典基石 / 前沿顶会 / 中间过渡）
- AI 辅助论文筛选（接入 OpenAI、Anthropic、Google Gemini 三家模型）
- 领域学习路径生成（输入研究方向，AI 生成 5-8 篇关键论文的结构化阅读路线图）
- GitHub / Google OAuth 社交登录
- 移动端响应式设计

---

## 2. 前端技术

### Next.js 14 (App Router)

**是什么：** React 元框架，提供服务端渲染（SSR）、静态生成（SSG）、API 路由、文件系统路由等能力。

**在项目中的角色：** 项目的核心框架，承载了整个前端和后端。

**具体应用：**
- **App Router 文件系统路由：** 每个页面对应 `app/` 目录下的 `page.tsx` 文件。例如 `app/recommend/page.tsx` 对应 `/recommend` 路由，`app/learning-path/page.tsx` 对应 `/learning-path` 路由。
- **Server Components（服务端组件）：** 页面级组件（如 `page.tsx`）默认在服务端运行，可以直接调用数据库查询（如 `getTodayRecommendations(userId)`），无需编写额外 API。数据在服务端获取后作为 props 传递给客户端组件。
- **Client Components（客户端组件）：** 需要交互的组件（如 `recommend-client.tsx`、`learning-path-client.tsx`）使用 `'use client'` 标记，在浏览器端运行，管理状态和用户事件。
- **API Routes：** `app/api/` 目录下的 `route.ts` 文件定义 RESTful API 端点。例如 `app/api/recommendations/generate/route.ts` 处理 POST 请求生成推荐。
- **Middleware（中间件）：** `middleware.ts` 在每个请求到达路由之前执行，实现了路由保护——未登录用户访问 `/dashboard`、`/papers`、`/recommend` 等页面时自动重定向到登录页。
- **`dynamic = 'force-dynamic'`：** 在需要实时数据的页面上禁用静态缓存，确保每次请求都获取最新数据。
- **`maxDuration = 60`：** 为耗时的 API 路由（如 AI 推荐生成）设置 Serverless Function 超时时间。

**掌握的能力：** 服务端/客户端组件拆分策略、数据获取模式（Server Component 直接查询 vs API Route）、中间件路由保护、Serverless Function 超时控制。

---

### React 18 + Hooks

**是什么：** 用于构建用户界面的 JavaScript 库。

**在项目中的角色：** 所有 UI 组件的基础。

**具体应用：**
- **`useState`：** 管理客户端交互状态，如推荐列表 `recommendations`、选中的领域 `selectedTopicId`、加载状态 `loading`、错误信息 `error`。
- **`useEffect`（间接）：** 通过 Server Component 的数据传递模式，减少了对 `useEffect` 数据获取的依赖。
- **组件设计模式：** 采用"服务端获取 + 客户端交互"分离模式。例如 `page.tsx`（服务端）查询数据库获取初始推荐列表，传入 `RecommendClient`（客户端）作为 `initialRecommendations` prop。
- **回调 Props 模式：** `GenerateButton` 通过 `onResult`、`onError` 回调将结果传回父组件，实现关注点分离。

**掌握的能力：** 函数式组件 + Hooks 状态管理、父子组件通信模式、Server/Client 组件协作。

---

### TypeScript (Strict Mode)

**是什么：** JavaScript 的强类型超集。

**在项目中的角色：** 全项目使用 TypeScript strict mode，`tsconfig.json` 中 `"strict": true`。

**具体应用：**
- **接口定义：** 为每个数据结构定义明确的类型。例如 `SemanticScholarPaper`、`RecommendationFull`、`LearningPathFull`、`AiConfig`。
- **类型安全的 API 交互：** API 请求和响应都有类型约束，前端 `fetch` 后用 `as typeof data` 类型断言确保类型安全。
- **Prisma 类型推导：** 利用 Prisma 的 `ReturnType` + `Awaited` 自动推导数据库查询结果类型，如 `RecommendationFull`。
- **泛型应用：** `Record<PaperType, string>` 定义类型标签映射，`Set<string>` 用于去重集合。

**掌握的能力：** 严格类型系统、接口设计、类型推导、泛型使用。

---

### Tailwind CSS

**是什么：** 原子化 CSS 框架，通过组合 utility class 构建界面。

**在项目中的角色：** 项目的唯一 CSS 方案，不编写任何自定义 CSS 文件。

**具体应用：**
- **响应式设计：** 使用 `md:inline`、`sm:inline` 前缀实现移动端适配。例如导航栏中"学习路径"文字在小屏幕隐藏：`<span className="hidden md:inline">学习路径</span>`。
- **暗色模式：** 使用 `dark:` 前缀支持暗色主题，如 `dark:bg-amber-900/20`、`dark:text-amber-300`。
- **动态样式：** 条件类名实现状态切换，如论文卡片的左边框颜色 `${item.isCore ? 'border-l-4 border-l-primary' : 'opacity-80'}`。
- **布局系统：** `flex`、`grid`、`gap`、`space-y` 等构建页面布局。

**掌握的能力：** 原子化 CSS 设计理念、响应式布局、暗色模式适配、动态条件样式。

---

### shadcn/ui + Radix UI

**是什么：** shadcn/ui 是一套基于 Radix UI 的可复制组件库。Radix UI 提供无样式但功能完整的无障碍组件。

**在项目中的角色：** 提供 Button、Card、Input、Badge、Dialog、Tabs、Switch 等基础 UI 组件。

**具体应用：**
- **组件组合：** `<Card>` + `<CardContent>` 构建论文卡片，`<Button variant="outline">` 构建操作按钮。
- **变体系统：** 使用 `class-variance-authority (cva)` 管理组件变体，如 `<Button variant="ghost" size="sm">`。
- **无障碍性：** Radix UI 底层自动处理 ARIA 属性、键盘导航、焦点管理。

**掌握的能力：** 组件库集成、变体系统设计、无障碍设计实践。

---

### Lucide React

**是什么：** 轻量级 SVG 图标库。

**在项目中的角色：** 为全站提供图标，如 `Sparkles`（推荐页）、`MapPin`（学习路径）、`BookOpen`（品牌 logo）、`Loader2`（加载动画）、`Zap`（前沿论文标签）。

---

### next-intl

**是什么：** Next.js 的国际化（i18n）库。

**在项目中的角色：** 在 `layout.tsx` 中通过 `NextIntlClientProvider` 包裹整个应用，提供中英文国际化支持。通过 `getLocale()` 和 `getMessages()` 在服务端获取语言环境。

---

## 3. 后端技术

### Next.js API Routes

**是什么：** Next.js 内置的后端 API 能力，每个 `route.ts` 文件对应一个 API 端点。

**在项目中的角色：** 处理所有业务逻辑请求，包括论文推荐生成、学习路径生成、CRUD 操作。

**具体应用：**
- **RESTful 设计：** `POST /api/recommendations/generate` 生成推荐，`GET /api/learning-path/list` 获取历史路径，`DELETE /api/learning-path/detail?id=xxx` 删除路径。
- **请求校验：** 每个路由开头检查认证状态 (`await auth()`)、输入类型校验、长度限制。
- **错误处理：** 统一返回 JSON 格式错误（避免 Vercel 超时返回 HTML 导致前端 `JSON.parse` 失败的问题——这是实际遇到并修复的 bug）。
- **流量控制：** 使用内存级 rate limiter 限制每个用户的请求频率（推荐 30 次/小时，学习路径 10 次/小时）。

**掌握的能力：** RESTful API 设计、输入校验、错误处理策略、Rate Limiting 实现。

---

### 内存级 Rate Limiter

**是什么：** 自行实现的请求频率限制器 (`lib/rate-limit.ts`)。

**在项目中的角色：** 防止用户滥用 AI 推荐和学习路径生成接口。

**实现原理：** 使用 `Map<string, {count, resetAt}>` 存储每个 key 的请求计数和重置时间，超过阈值返回 429 状态码和 `Retry-After` 头部。每次请求时清理过期条目防止内存泄漏。

---

### Cron Job（定时任务）

**是什么：** 通过 `vercel.json` 配置的定时任务。

**在项目中的角色：** 每天 UTC 0:00 自动为所有用户生成论文推荐 (`/api/cron/recommend`)，每 5 天发送一次 keepalive 请求防止数据库休眠。

---

## 4. 数据库与 ORM

### PostgreSQL (Supabase)

**是什么：** 关系型数据库，通过 Supabase 提供的托管 PostgreSQL 服务。

**在项目中的角色：** 存储所有业务数据——用户、论文、推荐、学习路径。

**数据模型：**
- **User** — 用户信息（OAuth 关联）
- **Paper** — 论文元数据（标题、摘要、arXiv ID、Semantic Scholar ID、引用数、venue）
- **UserPaper** — 用户的论文阅读记录（状态、评分、笔记、标签）
- **Topic** — 用户关注领域（arXiv 分类、关键词）
- **Recommendation** — 推荐记录（论文类型、AI 推理说明、去重标记）
- **LearningPath / LearningPathPaper** — 学习路径和路径中的论文（阅读顺序、领域角色、核心/扩展标记）

**掌握的能力：** 关系型数据库设计、外键约束与级联删除、复合唯一索引、查询性能优化（创建针对性索引）。

---

### Prisma ORM

**是什么：** TypeScript-first 的 ORM，提供类型安全的数据库操作。

**在项目中的角色：** 项目与 PostgreSQL 之间的桥梁，负责 schema 定义、迁移、查询。

**具体应用：**
- **Schema 即代码：** 在 `schema.prisma` 中定义所有模型和关系，运行 `prisma migrate` 自动生成 SQL 迁移。
- **类型安全查询：** `db.recommendation.findMany({ where: { userId, dismissed: false }, include: { paper: true, topic: true } })` — Prisma 自动推导返回类型。
- **`$extends` 扩展：** 自定义 computed field 实现 JSON 字段的自动解析。数据库中 `authors` 存储为 JSON 字符串 `'["Alice","Bob"]'`，通过 `$extends` 的 `compute` 在读取时自动转换为 `string[]`，对业务代码透明。
- **Upsert 模式：** 论文入库采用"先查后创建"模式，通过 `semanticScholarId` 和 `arxivId` 两个唯一索引去重。

**掌握的能力：** ORM 使用、数据库迁移管理、Prisma Client Extensions、Upsert 去重模式。

---

## 5. 认证与安全

### NextAuth.js v5 (Auth.js)

**是什么：** Next.js 的认证库，支持 OAuth、JWT、数据库会话等多种方式。

**在项目中的角色：** 实现 GitHub 和 Google 两种 OAuth 社交登录。

**具体应用：**
- **OAuth 流程：** 配置 GitHub Provider 和 Google Provider，用户点击"GitHub 登录"后跳转授权页，回调后自动创建用户记录。
- **JWT Session：** 使用 `strategy: 'jwt'`，在 JWT token 中存储用户 ID，避免每次请求查询数据库。
- **PrismaAdapter：** 将 NextAuth 的用户、账户、Session 数据自动同步到 Prisma 管理的 PostgreSQL。
- **Middleware 路由保护：** 通过 Next.js Middleware 在请求层拦截未认证访问，受保护路径（`/dashboard`、`/papers`、`/recommend`、`/settings`）自动重定向到登录页。
- **API 路由认证检查：** 每个 API 路由的第一行都是 `const session = await auth()`，未认证返回 401。

**掌握的能力：** OAuth 2.0 流程、JWT 认证机制、中间件路由保护、API 认证设计。

---

### 安全实践

- **环境变量管理：** 所有敏感信息（数据库 URL、OAuth Secret、API Key）通过环境变量注入，`.env` 文件被 `.gitignore` 和 `.vercelignore` 排除。
- **输入校验：** API 路由对所有用户输入进行类型检查和长度限制。
- **API Key 客户端存储：** 用户的 AI API Key 存储在浏览器 `localStorage`（`ai-recommendation-settings`），不经过服务端存储，降低泄露风险。
- **Rate Limiting：** 防止滥用和 DDoS。

---

## 6. 外部 API 集成

### Semantic Scholar API

**是什么：** Allen AI 提供的学术论文搜索 API，提供论文元数据、引用数、发表 venue 等信息。

**在项目中的角色：** 论文推荐系统的主要数据源，提供高质量的论文质量指标。

**具体应用：**
- **三类论文搜索：** 根据发表年份范围搜索不同类型论文——经典基石（5 年以上高引）、前沿顶会（近 2 年）、中间过渡（2-5 年）。
- **Top Venue 优先排序：** 按 arXiv 分类映射顶级会议列表（如 `cs.CV` → CVPR, ICCV, ECCV），搜索结果中匹配 top venue 的论文排在前面。
- **API Key 支持：** 通过 `SEMANTIC_SCHOLAR_API_KEY` 环境变量配置，提升请求配额。
- **429 限速处理：** 免费接口限速严格（~100 次/5 分钟），采用 fail-fast 策略（不重试），失败时快速切换到 arXiv 回退。

**掌握的能力：** 第三方 API 集成、请求限速处理、降级回退策略。

---

### arXiv API

**是什么：** 康奈尔大学维护的预印本论文库 API。

**在项目中的角色：** Semantic Scholar 的回退数据源。

**具体应用：**
- **分类搜索：** `cat:cs.CV+AND+(all:keyword1+OR+all:keyword2)` 按 arXiv 分类 + 关键词搜索。
- **全文搜索：** `ti:query+OR+abs:query` 按标题和摘要全文搜索（用于学习路径功能，不依赖分类限制）。
- **XML 解析：** arXiv 返回 Atom XML 格式，使用正则表达式解析 `<entry>`、`<title>`、`<summary>`、`<author>` 等字段。
- **自动类型分类：** arXiv 论文按发表年份自动归类为三种推荐类型。

**掌握的能力：** XML API 解析、多数据源回退架构、搜索策略设计。

---

## 7. AI 多模型接入

### 多 LLM Provider 架构

**是什么：** 同时接入 OpenAI、Anthropic (Claude)、Google Gemini 三家 AI 模型。

**在项目中的角色：** 为论文推荐和学习路径生成提供 AI 智能筛选能力。用户可以自由选择使用哪家模型。

**具体应用：**

#### OpenAI SDK (`openai` npm 包)
```typescript
const client = new OpenAI({ apiKey: config.apiKey })
const res = await client.chat.completions.create({
  model: 'gpt-4o-mini',
  messages: [{ role: 'user', content: prompt }],
  temperature: 0.3,
  max_tokens: 2000,
})
```

#### Anthropic SDK (`@anthropic-ai/sdk`)
```typescript
const client = new Anthropic({ apiKey: config.apiKey })
const res = await client.messages.create({
  model: 'claude-haiku-4-5-20251001',
  max_tokens: 2000,
  messages: [{ role: 'user', content: prompt }],
})
```

#### Google Gemini SDK (`@google/generative-ai`)
```typescript
const client = new GoogleGenerativeAI(config.apiKey)
const genModel = client.getGenerativeModel({ model: 'gemini-2.0-flash' })
const result = await genModel.generateContent(prompt)
```

**架构设计：**
- **统一接口模式：** 三家 SDK 的调用差异封装在 `switch (config.provider)` 内部，对外提供统一的 `AiConfig` 接口。
- **Prompt 工程：** 结构化 prompt 模板，提供候选论文列表，要求 AI 返回 JSON 格式结果（指定字段和格式）。
- **容错设计：** AI 调用失败时回退到默认排序（按引用数排序的第一个候选论文）。
- **动态导入：** 使用 `await import('openai')` 动态导入 SDK，按需加载，减少 bundle 大小。

**掌握的能力：** 多 AI Provider 统一架构设计、Prompt Engineering、JSON 格式化输出、AI API 错误处理与容错。

---

## 8. 部署与运维

### Vercel

**是什么：** Next.js 官方推荐的部署平台，提供 Serverless Function、CDN、自动部署。

**在项目中的角色：** 承载整个 Web 应用的生产部署。

**具体应用：**
- **Serverless Functions：** 每个 API Route 自动部署为独立的 Serverless Function，按需执行，自动扩缩。
- **Cron Jobs：** 通过 `vercel.json` 配置定时任务（每日推荐生成、数据库 keepalive）。
- **环境变量：** 在 Vercel Dashboard 配置 `DATABASE_URL`、`AUTH_URL`、OAuth Secret 等生产环境变量。
- **自动部署：** 推送到 GitHub main 分支自动触发构建和部署。

**实际解决的问题：**
- Vercel Serverless Function 超时（hobby 计划 10s 限制）导致长时间 API 调用返回 HTML 错误页面，前端 `JSON.parse` 失败。解决方案：fail-fast + 回退策略。
- `.env` 文件泄露到 Vercel 导致生产环境使用 localhost URL。解决方案：创建 `.vercelignore`。
- OAuth `redirect_uri` 与 Vercel 域名不匹配。解决方案：配置 `AUTH_URL` 环境变量。

**掌握的能力：** Serverless 部署模型、生产环境调试、Vercel 平台运维。

---

### Supabase

**是什么：** 开源的 Firebase 替代品，提供托管 PostgreSQL、认证、实时订阅等服务。

**在项目中的角色：** 提供生产级 PostgreSQL 数据库。

**具体应用：**
- 数据库连接通过 `DATABASE_URL`（连接池）和 `DIRECT_URL`（直连，用于迁移）两个 URL。
- 通过 Supabase MCP 工具执行数据库迁移。

---

## 9. 开发工具链

| 工具 | 作用 |
|------|------|
| **pnpm** | 包管理器，monorepo 工作区支持（`pnpm --filter web`） |
| **ESLint** | JavaScript/TypeScript 代码规范检查 |
| **Prettier** | 代码格式化（配合 `prettier-plugin-tailwindcss` 自动排序 Tailwind 类名） |
| **Vitest** | 单元测试框架（兼容 Jest API，搭配 `@testing-library/react`） |
| **Git** | 版本控制，Conventional Commits 规范（`feat:`、`fix:`、`refactor:`、`docs:`） |

---

## 10. 架构设计能力

通过这个项目，实际练习和掌握的架构设计模式：

### 多数据源降级回退
```
Semantic Scholar → (429 失败) → arXiv 全文搜索 → (都失败) → 用户友好错误提示
```
这是一个经典的**熔断 + 回退**模式，确保系统在第三方 API 不可用时仍能提供服务。

### 去重机制设计
推荐系统的去重需要考虑：
- 用户阅读库中已有的论文（通过 `UserPaper` 表）
- 当天已推荐过的论文（通过 `Recommendation` 表按日期过滤）
- 跨数据源的同一论文（通过 `semanticScholarId` 和 `arxivId` 双重匹配）

### Server Component + Client Component 协作模式
```
page.tsx (Server) → 数据库查询 → 传递初始数据 → Client Component (交互状态管理)
```
解决了纯客户端方案中"刷新丢失数据"的问题。

### Prompt Engineering 最佳实践
- 结构化候选列表（编号 + 元数据）
- 明确输出格式要求（JSON schema）
- 角色设定 + 任务描述
- 中文输出指定

---

## 11. 简历可用的技能关键词

### 前端
`Next.js 14 (App Router)` · `React 18` · `TypeScript (Strict)` · `Tailwind CSS` · `shadcn/ui` · `Radix UI` · `Responsive Design` · `Server Components` · `Client Components`

### 后端
`Next.js API Routes` · `RESTful API Design` · `Rate Limiting` · `Cron Jobs` · `Middleware` · `Input Validation` · `Error Handling`

### 数据库
`PostgreSQL` · `Prisma ORM` · `Database Migration` · `Prisma Client Extensions` · `Supabase`

### 认证
`NextAuth.js v5` · `OAuth 2.0 (GitHub, Google)` · `JWT` · `Route Protection`

### AI / ML
`OpenAI API` · `Anthropic Claude API` · `Google Gemini API` · `Prompt Engineering` · `Multi-LLM Architecture` · `AI-Assisted Paper Recommendation`

### 外部 API
`Semantic Scholar API` · `arXiv API` · `XML Parsing` · `API Fallback & Circuit Breaker`

### 部署与工具
`Vercel (Serverless)` · `Supabase` · `Git (Conventional Commits)` · `pnpm Monorepo` · `ESLint` · `Prettier` · `Vitest`

### 架构设计
`Full-Stack Application` · `Multi-Source Fallback Pattern` · `Deduplication System` · `Server/Client Component Architecture`
