# Contributing to PaperTrail

感谢你对 PaperTrail 的关注！以下是参与贡献的指南。

## 行为准则

请保持友善、包容的沟通方式。我们欢迎来自不同背景的贡献者。

## 如何贡献

### 报告 Bug

1. 先搜索 [Issues](../../issues) 确认问题未被报告
2. 使用 **Bug Report** 模板创建新 Issue
3. 尽量提供复现步骤、截图或错误日志

### 提议新功能

1. 先开 Issue 描述你的想法，与维护者确认方向
2. 使用 **Feature Request** 模板
3. 大功能建议先讨论再动手，避免重复劳动

### 提交代码

#### 1. Fork & Clone

```bash
git clone https://github.com/YOUR_USERNAME/papertrail.git
cd papertrail
```

#### 2. 创建功能分支

分支命名遵循以下约定：

```
feat/add-export-papers
fix/arxiv-rate-limit
docs/update-readme
refactor/recommendation-logic
```

```bash
git checkout -b feat/your-feature-name
```

#### 3. 本地开发

按照 [README.md](README.md#-本地开发) 中的步骤配置开发环境。

#### 4. 代码规范

- **TypeScript**：`strict` 模式，禁止 `any`，使用 named exports
- **React**：函数式组件 + hooks，不使用 class 组件
- **CSS**：只使用 Tailwind utility classes
- **Python**：PEP 8，所有函数需要 type hints
- **提交信息**：遵循 [Conventional Commits](https://www.conventionalcommits.org/)

```
feat: add paper export to BibTeX
fix: handle arXiv API timeout gracefully
docs: add Railway deployment guide
refactor: extract email template builder
test: add unit tests for rank.py edge cases
```

#### 5. 运行测试

```bash
# 前端测试
pnpm --filter web test

# Python 测试
cd apps/recommender
pytest

# 类型检查
pnpm --filter web build
```

#### 6. 提交 Pull Request

1. 将分支推送到你的 Fork：
   ```bash
   git push origin feat/your-feature-name
   ```
2. 在 GitHub 上创建 Pull Request，填写模板中的所有必填项
3. 确保 CI 检查全部通过
4. 等待 Code Review，根据反馈修改

## 数据库 Schema 变更

修改 `apps/web/prisma/schema.prisma` 后**必须**：

```bash
pnpm --filter web db:migrate
```

并将生成的迁移文件一并提交。

## 目录约定

| 路径 | 用途 |
|------|------|
| `apps/web/app/` | Next.js 页面（App Router）|
| `apps/web/components/` | 可复用 React 组件 |
| `apps/web/lib/` | 纯函数、数据访问层 |
| `apps/web/app/api/` | API Route Handlers |
| `apps/recommender/` | Python 推荐微服务 |
| `packages/shared/` | 前后端共享类型 |

## 许可证

提交代码即表示你同意将贡献以 [MIT 协议](LICENSE) 授权。
