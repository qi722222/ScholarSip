# 论文推荐系统重构方案

## 目标

将现有的"每个领域推荐 1 篇最新 arXiv 论文"改为"用户选择一个领域，生成 3 篇不同类型的论文"，提升推荐质量和用户体验。

---

## 一、推荐的三种论文类型

每次生成推荐时，按以下三种类型各推荐一篇：

### 1. 经典基石（Foundational）
- **时间范围：** 发表 5 年以上（2021 年及更早）
- **筛选标准：** 高引用数（该领域 top），被大量后续工作引用
- **用户画像：** 适合刚接触该领域的学生或想补基础的研究者
- **Semantic Scholar 筛选：** `citationCount >= 阈值`，`year <= 当前年份 - 5`

### 2. 前沿顶会（Cutting-Edge）
- **时间范围：** 近 1-2 年（2025-2026）
- **筛选标准：** 发表在顶级会议/期刊上（如 NeurIPS, ICML, CVPR, ACL, AAAI 等）
- **用户画像：** 适合科研经验丰富、想追踪最新进展的研究者
- **Semantic Scholar 筛选：** `year >= 当前年份 - 2`，`venue` 匹配顶会列表

### 3. 中间过渡（Transitional）
- **时间范围：** 2-5 年（2022-2024）
- **筛选标准：** 有一定引用量，承上启下的工作
- **用户画像：** 想了解领域发展脉络的研究者
- **Semantic Scholar 筛选：** `year` 在中间范围，`citationCount` 中等偏上

---

## 二、数据源变更

### 从 arXiv → Semantic Scholar

**原因：** arXiv 是预印本服务器，缺少引用数、发表 venue、作者 h-index 等质量指标。

**Semantic Scholar API：**
- 端点：`https://api.semanticscholar.org/graph/v1/paper/search`
- 可用字段：`title`, `abstract`, `authors`, `year`, `citationCount`, `venue`, `externalIds`（含 arXiv ID）, `url`, `publicationDate`
- API Key：已在 `.env` 中预留 `SEMANTIC_SCHOLAR_API_KEY`（可选，无 key 有 rate limit）
- Rate limit：无 key 100 次/5 分钟，有 key 1 次/秒

**候选论文获取策略：**
- 每个类型各搜索 50-100 篇候选
- 通过不同的查询参数（year 范围、排序方式）分别获取三类候选
- 经典基石：按 `citationCount` 降序，限制 `year` 范围
- 前沿顶会：按 `publicationDate` 降序，限制 `year` 范围，过滤 venue
- 中间过渡：按 `citationCount` 降序，限制 `year` 范围

---

## 三、交互流程变更

### 当前流程
1. 用户点击"生成今日推荐"→ 为所有关注领域各生成 1 篇 → 展示列表

### 新流程
1. 用户在推荐页面**选择一个关注领域**（下拉框或卡片）
2. 点击"生成推荐"
3. 后端为该领域生成 3 篇论文（经典 / 前沿 / 中间各一篇）
4. 前端展示 3 张论文卡片，每张标注论文类型
5. 用户可以将感兴趣的论文加入阅读库
6. 用户可以无限次重新生成（每天不限次数），每次结果不同

---

## 四、去重逻辑

每次生成时，排除以下论文：

1. **用户阅读库中已有的论文** — 查询 `UserPaper` 表，获取该用户所有已保存论文的 `arxivId` / `semanticScholarId`
2. **当天已推荐过的论文** — 查询 `Recommendation` 表，获取当天该用户该领域已推荐的论文 ID

**实现方式：**
- 从 Semantic Scholar 获取较多候选（每类 50+）
- 在服务端过滤掉已存在于上述两个集合中的论文
- 从剩余候选中选取

---

## 五、偏好学习（后续迭代）

**第一阶段（本次不实现，仅预留数据）：**
- 在 `Recommendation` 表中记录论文类型（`paperType: 'foundational' | 'cutting_edge' | 'transitional'`）
- 用户将推荐论文加入阅读库时，记录他选择了哪种类型

**第二阶段（未来迭代）：**
- 统计用户对三种类型的选择比例
- 根据偏好调整推荐策略（例如偏好经典的用户，经典类候选多给几篇供 AI 挑选）

---

## 六、需要修改的文件

### 新增文件
- `apps/web/lib/semantic-scholar.ts` — Semantic Scholar API 客户端，搜索论文、获取引用数/venue/作者信息

### 修改文件

| 文件 | 改动内容 |
|------|----------|
| `apps/web/lib/recommendations.ts` | 重写 `generateRecommendations()`：接收单个 topicId，调用 Semantic Scholar 获取三类候选，去重，返回 3 篇 |
| `apps/web/app/api/recommendations/generate/route.ts` | 接收 `topicId` 参数，调用新的生成逻辑 |
| `apps/web/app/api/recommendations/generate-ai/route.ts` | 同上，AI 路径也改为三类推荐 |
| `apps/web/app/recommend/page.tsx` | 添加领域选择 UI，展示 3 张带类型标签的论文卡片 |
| `apps/web/components/recommendations/generate-button.tsx` | 改为接收选中的 topicId，传给 API |
| `apps/web/components/recommendations/recommendation-card.tsx` | 添加论文类型标签展示（经典/前沿/中间） |
| `apps/web/prisma/schema.prisma` | Recommendation 表添加 `paperType` 字段 |

### 可能需要新增的组件
- `apps/web/components/recommendations/topic-selector.tsx` — 领域选择下拉框组件

---

## 七、顶会列表（前沿类筛选用）

按领域分类的顶会参考列表（存在代码常量中）：

**AI / ML：** NeurIPS, ICML, ICLR, AAAI, IJCAI
**CV：** CVPR, ICCV, ECCV
**NLP：** ACL, EMNLP, NAACL, COLING
**Robotics：** ICRA, IROS, CoRL, RSS
**Systems：** OSDI, SOSP, NSDI, SIGCOMM
**Data：** KDD, SIGMOD, VLDB, ICDE

可后续扩展，或根据用户 topic 的 `arxivCategory` 自动匹配相关顶会。

---

## 八、API 设计

### POST `/api/recommendations/generate`

**请求体：**
```json
{
  "topicId": "cmmxk7sm00001q18mope4nn09"
}
```

**响应体：**
```json
{
  "recommendations": [
    {
      "id": "rec_1",
      "paperType": "foundational",
      "paper": { "title": "...", "authors": ["..."], "citationCount": 5000, "year": 2017, "venue": "NeurIPS" },
      "topic": { "name": "CV" }
    },
    {
      "id": "rec_2",
      "paperType": "cutting_edge",
      "paper": { "title": "...", "authors": ["..."], "citationCount": 50, "year": 2026, "venue": "CVPR" },
      "topic": { "name": "CV" }
    },
    {
      "id": "rec_3",
      "paperType": "transitional",
      "paper": { "title": "...", "authors": ["..."], "citationCount": 300, "year": 2023, "venue": "ICLR" },
      "topic": { "name": "CV" }
    }
  ]
}
```

### POST `/api/recommendations/generate-ai`

同上，增加 AI provider 配置字段。AI 在每个类型的候选池中挑选最相关的一篇。
