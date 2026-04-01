# ScholarSip — 简历项目描述

> 以下内容基于你在项目中的真实参与程度编写。每个技术关键词后附带面试应答指南。

---

## 项目简介（可直接复制到简历）

**ScholarSip — 论文追踪与智能推荐平台**

全栈 Web 应用，帮助研究者管理论文阅读、获取个性化推荐、生成领域学习路径。独立完成产品设计、需求定义、部署运维与迭代调试，使用 AI 辅助编程工具完成代码实现。

---

## 12 条项目描述（可直接复制到简历 bullet points）

### 产品与设计能力

**1. 设计了三类论文推荐系统的产品逻辑：按领域生成"经典基石 / 前沿顶会 / 中间过渡"三篇不同类型的论文推荐，每次点击生成不重复结果。**

（面试官问：为什么分成三类？→ 回答：如果只推荐最新 arXiv 论文，用户看到的都是未经验证的预印本，质量无法保证。分成三类是为了让用户既能看到领域奠基之作理解核心概念，又能看到最新进展了解前沿方向，中间过渡类论文则帮助理解从经典到前沿之间的技术演进。这三类论文的筛选条件不同——经典看引用数，前沿看发表 venue 和年份，过渡看时间窗口。）

**2. 设计了"领域学习路径"功能：用户输入一个研究方向，系统生成 5-8 篇关键论文的结构化阅读路线图，标注每篇论文的领域角色和阅读优先级。**

（面试官问：这个功能的设计思路是什么？→ 回答：灵感来自于新人进入一个研究领域时不知道从哪篇论文开始读的痛点。我希望系统能像一个导师一样，告诉你这个领域的发展脉络——先读哪篇奠基之作，再读哪篇突破性论文，最后看当前的 SOTA。所以每篇论文都标注了角色（foundational / breakthrough / improvement / sota）和是否是核心主线。）

**3. 做了关键的产品决策：拒绝让用户配置过多参数（如 h-index 阈值、venue 列表），改为系统内置 Top Venue 映射表，降低用户使用门槛。**

（面试官问：你怎么做的取舍？→ 回答：最初考虑过让用户自己设置筛选条件，比如最低引用数、指定会议列表。但这样做会让用户在使用推荐功能之前需要做太多决定，增加认知负担。所以我选择把 Top Venue 列表按 arXiv 分类内置在系统里（比如 cs.CV 对应 CVPR/ICCV/ECCV），用户只需要选择关注领域就能获得高质量推荐。）

---

### 技术架构理解

**4. 基于 Next.js 14 App Router 构建全栈应用，采用 Server Component 获取数据 + Client Component 管理交互状态的分离架构，解决了纯客户端方案中页面刷新丢失推荐数据的问题。**

（面试官问：Server Component 和 Client Component 怎么配合？→ 回答：推荐页面之前是纯客户端状态管理，用户生成推荐后如果刷新页面或者从别的页面返回，推荐列表就丢了。修复方案是让 page.tsx 作为 Server Component 在服务端查询今天已经生成的推荐，把结果作为 initialRecommendations prop 传给 Client Component。这样页面首次加载就有数据，用户点击生成新推荐时由 Client Component 管理后续的交互状态。）

**5. 使用 PostgreSQL（Supabase 托管）+ Prisma ORM 管理 6 个核心数据模型，设计了论文跨数据源去重机制（通过 Semantic Scholar ID 和 arXiv ID 双重匹配）。**

（面试官问：去重怎么做的？→ 回答：同一篇论文在 Semantic Scholar 和 arXiv 上有不同的 ID。数据库的 Paper 表同时存了 semanticScholarId 和 arxivId 两个唯一索引字段。每次推荐前，先查询用户阅读库里已有的论文和当天已推荐的论文，把它们的两种 ID 都放进一个 Set。新候选论文如果命中这个 Set 里的任何一个 ID，就跳过。这样即使数据来自不同源，也不会推荐重复论文。）

**6. 接入 OpenAI、Anthropic Claude、Google Gemini 三家 AI 模型，设计统一的 Provider 接口，用户可在前端自由切换，AI 从候选论文中智能筛选最相关的一篇。**

（面试官问：三个模型怎么统一调用的？→ 回答：定义了一个 AiConfig 接口包含 provider、apiKey、model 三个字段。在调用层用 switch-case 分别调用三家 SDK——OpenAI 用 chat.completions.create，Anthropic 用 messages.create，Gemini 用 generateContent。三家的 Prompt 是一样的，返回格式也统一要求 JSON。如果 AI 调用失败，会回退到按引用数排序的第一个候选论文，不会让用户看到空结果。用户的 API Key 存在浏览器 localStorage，不经过我们的服务器。）

---

### 问题解决与调试

**7. 发现并解决了 Semantic Scholar API 429 限速导致推荐全部失败的问题，设计了"Semantic Scholar → arXiv"多数据源降级回退方案。**

（面试官问：具体怎么回退的？→ 回答：Semantic Scholar 免费接口大约 100 次/5 分钟，三类论文搜索串行执行时经常全部 429。最初尝试用指数退避重试，但等待时间太长会触发 Vercel 的 Serverless Function 超时（hobby 计划 10 秒）。最终方案是 fail-fast——收到 429 立即抛错不重试，外层 catch 住后切换到 arXiv 搜索 50 篇论文，按发表年份自动归类为三种类型。这样即使 Semantic Scholar 完全不可用，用户仍然能看到推荐。）

**8. 定位并修复了 Vercel Serverless Function 超时返回 HTML 错误页面、前端 JSON.parse 报错的问题（`Unexpected token 'A'`）。**

（面试官问：这个问题怎么发现和解决的？→ 回答：用户点击生成推荐后看到一个奇怪的报错 `Unexpected token 'A', "An error o"...`。分析发现是 Vercel 函数超时后返回的是 HTML 错误页面而不是 JSON，前端 `res.json()` 解析 HTML 就报这个错。修复分两步：一是客户端给 `res.json()` 加了 try-catch，解析失败时根据 HTTP 状态码给出中文错误提示；二是优化后端去掉了重试机制，避免函数执行时间过长。）

**9. 发现 Gemini API 模型名格式错误（用户输入 "Gemini 2.5 Flash" 但 API 需要 "gemini-2.5-flash"），将自由文本输入改为下拉选择框，预设各 Provider 的可用模型列表。**

（面试官问：你怎么发现这个问题的？→ 回答：用户配置 AI 推荐时看到报错 "unexpected model name format"，但不知道正确的模型名应该是什么。原因是输入框让用户自己填模型名，大部分人会填显示名而不是 API ID。解决方案是改成下拉选择框，按 provider 分组预设可用模型列表（比如 Gemini 下拉里是 gemini-2.0-flash、gemini-2.5-flash 等），切换 provider 时自动重置模型选择。）

---

### 部署与运维

**10. 独立完成 Vercel + Supabase + GitHub OAuth 的生产环境部署，处理了 OAuth redirect_uri 不匹配、.env 泄露到生产环境等部署问题。**

（面试官问：部署过程中遇到什么问题？→ 回答：主要三个问题。一是 GitHub OAuth 的 callback URL 写的是 localhost，部署后域名变了导致 OAuth 失败，需要在 Vercel 环境变量里设置 AUTH_URL 为生产域名。二是本地 .env 里有 RECOMMENDER_SERVICE_URL=localhost:8000，被 Vercel CLI 上传到了生产环境，导致生产环境去连一个不存在的 localhost 服务。解决方案是创建 .vercelignore 排除 .env，代码里也加了 localhost URL 检测逻辑。三是 vercel.json 配置了无效的 regions 字段导致部署失败，移除后恢复。）

**11. 配置 Vercel Cron Job 实现每日自动推荐生成（UTC 0:00），以及每 5 天一次的数据库 keepalive 防止 Supabase 免费实例休眠。**

（面试官问：为什么需要 keepalive？→ 回答：Supabase 免费计划的数据库如果 7 天没有请求会自动暂停。配置一个每 5 天执行一次的 cron job 访问 `/api/cron/keepalive`，确保数据库保持活跃。每日推荐的 cron 则遍历所有用户的关注领域，为每个领域调用推荐生成函数。）

---

### 开发方式

**12. 使用 AI 辅助编程工具（Claude Code）完成代码实现，负责需求定义、架构决策、测试验证和迭代方向把控，积累了 AI-assisted development 的实战经验。**

（面试官问：你用 AI 写代码，那你自己的技术能力体现在哪里？→ 回答：AI 是执行工具，但产品该做成什么样、技术方案怎么选、出了问题怎么定位，这些都需要我自己判断。比如推荐系统最初设计成每个领域推荐 1 篇 arXiv 最新论文，是我发现这样推荐质量不好，提出了改成三类论文 + Semantic Scholar 的方案。再比如 429 限速的问题，我在线上环境反复测试、报告具体错误信息，AI 才能定位和修复。我认为未来软件工程的趋势就是人定义"做什么"和"为什么"，AI 负责"怎么做"，关键是你要能判断 AI 做得对不对。）

---

## 技术关键词（建议写在简历技能栏的）

只列你能在面试中讲清楚的：

- **Next.js (App Router)** — 你能讲 Server Component vs Client Component 的区别和配合方式
- **React** — 你能讲 useState、props 传递、组件拆分
- **TypeScript** — 你能讲为什么用 strict mode、接口定义的好处
- **Tailwind CSS** — 你能讲原子化 CSS 的理念和响应式设计
- **PostgreSQL + Prisma** — 你能讲数据模型设计、为什么用 ORM
- **NextAuth.js + OAuth 2.0** — 你能讲 OAuth 登录流程和 JWT session
- **Vercel + Supabase** — 你能讲 Serverless 部署和你踩过的坑
- **OpenAI / Anthropic / Gemini API** — 你能讲多模型统一接口和 Prompt 设计
- **RESTful API** — 你能讲 API 路由设计和认证检查
- **AI-Assisted Development** — 你能讲人机协作的工作模式和你的角色定位
