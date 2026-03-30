# ScholarSip 更新日志

记录每次大型功能更新和重要问题修复。

---

## v0.4.0 — 领域学习路径（计划中）

**日期：** 2026-03-29
**状态：** 设计阶段

### 功能概述

新增「领域学习路径」功能模块，为用户生成一条有逻辑的论文阅读路线图，帮助用户系统性理解一个研究方向的发展脉络。

### 核心设计

- **输入：** 用户输入一个研究方向（如 "Video Inpainting"、"Vision Transformer"）
- **输出：** 一条包含 5-8 篇关键论文的结构化阅读路径
- **每篇论文标注：**
  - 领域角色：奠基工作 / 关键突破 / 方法改进 / 当前 SOTA
  - 阅读优先级：核心主线 vs 扩展阅读
  - 一句话说明：为什么读这篇、它解决了什么问题
- **总结输出：** 推荐阅读顺序（如 1→3→5→7）+ 整体脉络概述

### 技术方案

- 复用用户已有的 AI 设置（Gemini / OpenAI / Anthropic）生成领域分析
- Semantic Scholar 获取论文元数据（引用数、年份、venue），arXiv 做回退
- 路径数据存入数据库，用户可反复查看、把论文加入阅读库
- 独立页面入口 `/learning-path`

### 涉及文件（预计）

| 操作 | 文件 |
|------|------|
| 新增 | `apps/web/app/learning-path/page.tsx` — 学习路径主页 |
| 新增 | `apps/web/lib/learning-path.ts` — 路径生成逻辑 |
| 新增 | `apps/web/components/learning-path/` — 路径展示组件 |
| 修改 | `apps/web/prisma/schema.prisma` — 新增 LearningPath 相关模型 |

---

## v0.3.0 — 三类论文推荐 + Semantic Scholar

**日期：** 2026-03-28
**状态：** 已完成

### 功能概述

将推荐系统从"每个领域推荐 1 篇 arXiv 最新论文"重构为"用户选择一个领域，生成 3 篇不同类型的论文"。

### 核心改动

- **数据源切换：** arXiv → Semantic Scholar（含引用数、venue、作者信息等质量指标）
- **三类推荐：**
  - 经典基石（Foundational）：5 年以上，高引用，领域奠基之作
  - 前沿顶会（Cutting-Edge）：近 2 年，发表在顶级会议/期刊
  - 中间过渡（Transitional）：2-5 年，承上启下的工作
- **交互改版：** 用户先选择一个关注领域 → 点击生成 → 展示 3 张带类型标签的论文卡片
- **去重逻辑：** 排除用户阅读库已有 + 当天已推荐的论文
- **无限次生成：** 每天不限次数，每次返回不同的 3 篇

### 涉及文件

| 操作 | 文件 |
|------|------|
| 新增 | `apps/web/lib/semantic-scholar.ts` |
| 新增 | `apps/web/app/recommend/recommend-client.tsx` |
| 新增 | `apps/web/components/recommendations/topic-selector.tsx` |
| 修改 | `apps/web/lib/recommendations.ts`（重写核心逻辑） |
| 修改 | `apps/web/app/api/recommendations/generate/route.ts` |
| 修改 | `apps/web/app/api/recommendations/generate-ai/route.ts` |
| 修改 | `apps/web/app/recommend/page.tsx` |
| 修改 | `apps/web/components/recommendations/recommendation-card.tsx` |
| 修改 | `apps/web/components/recommendations/generate-button.tsx` |
| 修改 | `apps/web/prisma/schema.prisma`（Paper 新增字段、Recommendation 新增 paperType） |

详细设计文档：[recommendation-redesign-spec.md](recommendation-redesign-spec.md)

---

## v0.2.x — Bug 修复合集

**日期：** 2026-03-27 ~ 2026-03-29
**状态：** 已完成

### Fix: Semantic Scholar 限速导致全部失败 (v0.2.3)

**问题：** Semantic Scholar 免费接口限速严格（无 Key 约 100 次/5 分钟），三次搜索经常全部 429，用户看不到任何推荐。

**修复：**
- 新增 arXiv 回退机制：Semantic Scholar 失败时自动切换到 arXiv 搜索
- arXiv 回退按论文发表年份自动归类为三种类型
- 去掉 429 重试（避免 Vercel 函数超时），改为快速失败 + 回退

**涉及文件：** `lib/recommendations.ts`, `lib/semantic-scholar.ts`

### Fix: Vercel 函数超时返回 HTML (v0.2.2)

**问题：** Semantic Scholar 重试等待时间过长，导致 Vercel Serverless Function 超时，返回 HTML 错误页面而非 JSON，前端 `res.json()` 报 `Unexpected token 'A'`。

**修复：**
- 客户端增加非 JSON 响应容错处理
- 缩短搜索间隔（4s → 2s）
- 去掉指数退避重试机制

**涉及文件：** `components/recommendations/generate-button.tsx`, `lib/semantic-scholar.ts`

### Fix: 推荐只出现 1 篇而非 3 篇 (v0.2.1)

**问题：** 三类 Semantic Scholar 搜索并行执行，触发 429 限速，导致 2 个搜索失败只返回 1 篇。

**修复：** 改为串行搜索，每次间隔 2 秒。

**涉及文件：** `lib/recommendations.ts`, `app/api/recommendations/generate-ai/route.ts`

### Fix: 推荐页刷新后丢失已生成论文 (v0.2.0)

**问题：** 推荐页纯客户端状态管理，刷新或从其他页面返回后推荐列表清空。

**修复：** 服务端页面加载时查询今日已生成推荐并传入客户端组件作为初始值。

**涉及文件：** `app/recommend/page.tsx`, `app/recommend/recommend-client.tsx`

---

## v0.1.x — 首次部署与基础修复

**日期：** 2026-03-20 ~ 2026-03-27
**状态：** 已完成

### Fix: Gemini API 模型名格式错误 (v0.1.5)

**问题：** 用户在 AI 设置中手动输入模型名 "Gemini 2.5 Flash"（显示名），实际 API 需要 "gemini-2.5-flash"（ID 格式），调用失败。

**修复：** 模型名输入框改为下拉选择，预设各 provider 的常用模型列表。

**涉及文件：** `components/settings/ai-settings-card.tsx`

### Fix: AI 生成推荐报错信息不可见 (v0.1.4)

**问题：** `generate-ai` 路由中 AI 调用失败时用 `catch + continue` 静默吞掉错误，返回空结果，用户只看到"未找到匹配论文"。

**修复：** 收集错误信息，当所有 topic 都失败时返回具体错误原因给前端展示。

**涉及文件：** `app/api/recommendations/generate-ai/route.ts`, `components/recommendations/generate-button.tsx`

### Fix: .env 泄露到 Vercel (v0.1.3)

**问题：** 本地 `.env` 包含 `RECOMMENDER_SERVICE_URL=http://localhost:8000`，被 Vercel CLI 上传到生产环境，导致推荐系统尝试连接不存在的 localhost 服务。

**修复：**
- 创建 `.vercelignore` 排除 `.env` 文件
- 代码中增加 localhost URL 检测，忽略指向 localhost 的 RECOMMENDER_SERVICE_URL

**涉及文件：** `.vercelignore`, `lib/recommendations.ts`

### Fix: OAuth redirect_uri 错误 (v0.1.2)

**问题：** GitHub OAuth callback URL 与 Vercel 部署域名不匹配。

**修复：** Vercel 环境变量新增 `AUTH_URL=https://scholar-sip-web.vercel.app`。

### Fix: Vercel 部署失败 (v0.1.1)

**问题：** `vercel.json` 中包含无效的 `"regions": ["nrt1"]`，导致部署失败。

**修复：** 移除 regions 配置，仅保留 crons 配置。

**涉及文件：** `apps/web/vercel.json`

### 首次部署 (v0.1.0)

- Vercel 部署成功：https://scholar-sip-web.vercel.app
- Supabase PostgreSQL 数据库接入
- GitHub OAuth 登录
- 论文管理（CRUD）
- 关注领域设置
- 每日推荐（arXiv 数据源）
- AI 推荐（OpenAI / Anthropic / Gemini）
