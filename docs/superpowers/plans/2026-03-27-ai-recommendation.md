# AI Recommendation Feature Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow users to optionally use an LLM (OpenAI / Anthropic / Gemini / Custom) for paper recommendations, with API key stored in localStorage.

**Architecture:** A new `/api/recommendations/generate-ai` route accepts provider + apiKey in the request body, fetches arXiv candidate papers server-side, calls the chosen LLM to pick the best paper per topic + generate a reasoning sentence, then saves results to the DB. Frontend reads localStorage for AI settings and routes the generate button to the appropriate endpoint.

**Tech Stack:** Next.js App Router, Prisma, `openai` SDK, `@anthropic-ai/sdk`, `@google/generative-ai`, arXiv Atom API, Radix UI Switch, Tailwind CSS

**Design doc:** `AI_RECOMMENDATION_DESIGN.md` (project root)

---

## File Map

| File | Action | Responsibility |
|------|--------|----------------|
| `apps/web/prisma/schema.prisma` | Modify | Add `aiReasoning String?` to Recommendation |
| `apps/web/lib/arxiv.ts` | Modify | Add `searchArxivPapers()` for category+keyword search |
| `apps/web/lib/ai-recommender.ts` | Create | Multi-provider LLM call, returns chosen arxivId + reasoning |
| `apps/web/app/api/recommendations/generate-ai/route.ts` | Create | POST handler: auth → topics → arXiv → AI → DB |
| `apps/web/components/ui/switch.tsx` | Create | shadcn-style Switch component (needs `@radix-ui/react-switch`) |
| `apps/web/components/settings/ai-settings-card.tsx` | Create | Client component: AI toggle + provider/key form, persists to localStorage |
| `apps/web/app/settings/topics/page.tsx` | Modify | Add `<AiSettingsCard />` unconditionally at bottom |
| `apps/web/components/recommendations/generate-button.tsx` | Modify | Read localStorage, route to generate-ai if AI enabled |
| `apps/web/components/recommendations/recommendation-card.tsx` | Modify | Show `aiReasoning` when present |

---

## Task 1: Install dependencies

**Files:**
- Modify: `apps/web/package.json`

- [ ] **Step 1: Install AI SDKs and Radix Switch**

```bash
cd apps/web && pnpm add openai @anthropic-ai/sdk @google/generative-ai @radix-ui/react-switch
```

Expected: packages added, no peer-dep errors.

- [ ] **Step 2: Commit**

```bash
git add apps/web/package.json pnpm-lock.yaml
git commit -m "chore: add AI SDK dependencies"
```

---

## Task 2: Add Switch UI component

**Files:**
- Create: `apps/web/components/ui/switch.tsx`

- [ ] **Step 1: Create Switch component**

```tsx
// apps/web/components/ui/switch.tsx
'use client'

import * as React from 'react'
import * as SwitchPrimitive from '@radix-ui/react-switch'
import { cn } from '@/lib/utils'

export function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        'peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input',
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="pointer-events-none block h-4 w-4 rounded-full bg-background shadow-lg ring-0 transition-transform data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0" />
    </SwitchPrimitive.Root>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/web/components/ui/switch.tsx
git commit -m "feat: add Switch UI component"
```

---

## Task 3: Add aiReasoning field to DB schema

**Files:**
- Modify: `apps/web/prisma/schema.prisma`
- Run: migration + prisma generate

- [ ] **Step 1: Add field to Recommendation model**

In `schema.prisma`, find the `Recommendation` model and add after `dismissed`:

```prisma
aiReasoning   String?
```

The model should look like:
```prisma
model Recommendation {
  id            String   @id @default(cuid())
  userId        String
  paperId       String
  topicId       String
  score         Float
  recommendedAt DateTime @default(now())
  isRead        Boolean  @default(false)
  dismissed     Boolean  @default(false)
  aiReasoning   String?

  user  User  @relation(fields: [userId], references: [id], onDelete: Cascade)
  paper Paper @relation(fields: [paperId], references: [id], onDelete: Cascade)
  topic Topic @relation(fields: [topicId], references: [id], onDelete: Cascade)

  @@unique([userId, paperId, topicId, recommendedAt])
  @@index([userId, recommendedAt(sort: Desc)])
  @@index([userId, dismissed, recommendedAt(sort: Desc)])
}
```

- [ ] **Step 2: Run migration**

```bash
cd apps/web && pnpm db:migrate
```

When prompted for migration name, enter: `add_ai_reasoning_to_recommendation`

Expected: migration created and applied, no errors.

- [ ] **Step 3: Regenerate Prisma client**

```bash
cd apps/web && pnpm dlx prisma generate
```

Expected: Prisma client regenerated, `aiReasoning` field now available on `Recommendation` type.

- [ ] **Step 4: Commit**

```bash
git add apps/web/prisma/schema.prisma apps/web/prisma/migrations/
git commit -m "feat: add aiReasoning field to Recommendation"
```

---

## Task 4: Add arXiv search function

**Files:**
- Modify: `apps/web/lib/arxiv.ts`

The existing file only fetches a single paper by ID. We need to search by category + keywords.

- [ ] **Step 1: Add `searchArxivPapers` to `lib/arxiv.ts`**

Append to the end of the existing file. Note: `getTagContent` is already defined at line 61 — do NOT duplicate it.

```ts
export interface ArxivSearchResult {
  arxivId: string
  title: string
  authors: string[]
  abstract: string
  url: string
  publishedAt: string | null
}

/**
 * Search arXiv for recent papers matching a category + keywords.
 * Returns up to `maxResults` papers sorted by submission date (newest first).
 * Respects arXiv rate limit: caller should space calls ≥ 3 seconds apart.
 */
export async function searchArxivPapers(
  arxivCategory: string,
  keywords: string[],
  maxResults = 20
): Promise<ArxivSearchResult[]> {
  const catQuery = `cat:${arxivCategory}`
  const kwQuery =
    keywords.length > 0
      ? '+AND+(' + keywords.map((k) => `all:${encodeURIComponent(k)}`).join('+OR+') + ')'
      : ''
  const query = catQuery + kwQuery

  const url =
    `https://export.arxiv.org/api/query` +
    `?search_query=${query}` +
    `&sortBy=submittedDate&sortOrder=descending` +
    `&max_results=${maxResults}`

  const res = await fetch(url, {
    headers: { 'User-Agent': process.env.ARXIV_USER_AGENT ?? 'ScholarSip/0.1.0' },
  })

  if (!res.ok) throw new Error(`arXiv search failed: ${res.status}`)

  const xml = await res.text()
  return parseArxivSearchResults(xml)
}

function parseArxivSearchResults(xml: string): ArxivSearchResult[] {
  const results: ArxivSearchResult[] = []
  const entryRe = /<entry>([\s\S]*?)<\/entry>/g
  let match: RegExpExecArray | null

  while ((match = entryRe.exec(xml)) !== null) {
    const entry = match[1]

    // Extract arxiv ID from <id>http://arxiv.org/abs/2301.07041v1</id>
    const idMatch = entry.match(/<id>.*\/abs\/([^<v]+)/)
    if (!idMatch) continue
    const arxivId = idMatch[1].trim()

    const title = getTagContent(entry, 'title').replace(/\s+/g, ' ')
    const abstract = getTagContent(entry, 'summary').replace(/\s+/g, ' ')
    const publishedRaw = getTagContent(entry, 'published')

    const authors: string[] = []
    const authorRe = /<author>\s*<name>([\s\S]*?)<\/name>/g
    let authorMatch: RegExpExecArray | null
    while ((authorMatch = authorRe.exec(entry)) !== null) {
      authors.push(authorMatch[1].trim())
    }

    results.push({
      arxivId,
      title,
      authors,
      abstract,
      url: `https://arxiv.org/abs/${arxivId}`,
      publishedAt: publishedRaw || null,
    })
  }

  return results
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/web/lib/arxiv.ts
git commit -m "feat: add arXiv keyword search function"
```

---

## Task 5: Create multi-provider AI recommender

**Files:**
- Create: `apps/web/lib/ai-recommender.ts`

- [ ] **Step 1: Create `lib/ai-recommender.ts`**

```ts
// apps/web/lib/ai-recommender.ts

import type { ArxivSearchResult } from './arxiv'

export type AiProvider = 'openai' | 'anthropic' | 'gemini' | 'custom'

export interface AiConfig {
  provider: AiProvider
  apiKey: string
  model?: string
  baseUrl?: string
}

export interface AiPickResult {
  arxivId: string
  reasoning: string
}

const DEFAULT_MODELS: Record<AiProvider, string> = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-haiku-4-5-20251001',
  gemini: 'gemini-2.0-flash',
  custom: '',
}

function buildPrompt(
  topicName: string,
  arxivCategory: string,
  keywords: string[],
  papers: ArxivSearchResult[]
): string {
  const paperList = papers
    .map(
      (p, i) =>
        `[${i + 1}] ID: ${p.arxivId}\nTitle: ${p.title}\nAbstract: ${p.abstract.slice(0, 300)}`
    )
    .join('\n\n')

  return `You are a research assistant helping a user find the most relevant academic paper.

Topic: "${topicName}" (arXiv category: ${arxivCategory})
Keywords of interest: ${keywords.join(', ')}

Below are ${papers.length} candidate papers from arXiv. Pick the single most relevant one.

${paperList}

Respond with ONLY valid JSON in this exact format (no markdown, no extra text):
{"arxivId": "<the chosen paper's ID>", "reasoning": "<one sentence explaining why this paper is most relevant>"}`
}

async function callOpenAI(prompt: string, config: AiConfig): Promise<AiPickResult> {
  const { default: OpenAI } = await import('openai')
  const client = new OpenAI({
    apiKey: config.apiKey,
    ...(config.baseUrl ? { baseURL: config.baseUrl } : {}),
  })
  const model = config.model || DEFAULT_MODELS[config.provider]
  const response = await client.chat.completions.create({
    model,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.3,
    max_tokens: 200,
  })
  const text = response.choices[0]?.message?.content ?? ''
  return parseAiResponse(text)
}

async function callAnthropic(prompt: string, config: AiConfig): Promise<AiPickResult> {
  const Anthropic = (await import('@anthropic-ai/sdk')).default
  const client = new Anthropic({ apiKey: config.apiKey })
  const model = config.model || DEFAULT_MODELS.anthropic
  const response = await client.messages.create({
    model,
    max_tokens: 200,
    messages: [{ role: 'user', content: prompt }],
  })
  const block = response.content[0]
  const text = block.type === 'text' ? block.text : ''
  return parseAiResponse(text)
}

async function callGemini(prompt: string, config: AiConfig): Promise<AiPickResult> {
  const { GoogleGenerativeAI } = await import('@google/generative-ai')
  const client = new GoogleGenerativeAI(config.apiKey)
  const model = config.model || DEFAULT_MODELS.gemini
  const genModel = client.getGenerativeModel({ model })
  const result = await genModel.generateContent(prompt)
  const text = result.response.text()
  return parseAiResponse(text)
}

function parseAiResponse(text: string): AiPickResult {
  const cleaned = text.replace(/```json\n?|\n?```/g, '').trim()
  try {
    const parsed = JSON.parse(cleaned) as { arxivId: unknown; reasoning: unknown }
    if (typeof parsed.arxivId !== 'string' || typeof parsed.reasoning !== 'string') {
      throw new Error('Invalid AI response shape')
    }
    return { arxivId: parsed.arxivId, reasoning: parsed.reasoning }
  } catch {
    throw new Error(`Failed to parse AI response: ${text.slice(0, 100)}`)
  }
}

export async function pickBestPaper(
  topicName: string,
  arxivCategory: string,
  keywords: string[],
  candidates: ArxivSearchResult[],
  config: AiConfig
): Promise<AiPickResult> {
  if (candidates.length === 0) throw new Error('No candidates provided')
  const prompt = buildPrompt(topicName, arxivCategory, keywords, candidates)
  switch (config.provider) {
    case 'openai':
    case 'custom':
      return callOpenAI(prompt, config)
    case 'anthropic':
      return callAnthropic(prompt, config)
    case 'gemini':
      return callGemini(prompt, config)
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/web/lib/ai-recommender.ts
git commit -m "feat: add multi-provider AI recommender lib"
```

---

## Task 6: Create generate-ai API route

**Files:**
- Create: `apps/web/app/api/recommendations/generate-ai/route.ts`

- [ ] **Step 1: Create the route**

```ts
// apps/web/app/api/recommendations/generate-ai/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { db } from '@/lib/db'
import { rateLimit } from '@/lib/rate-limit'
import { searchArxivPapers, type ArxivSearchResult } from '@/lib/arxiv'
import { pickBestPaper, type AiConfig, type AiProvider, type AiPickResult } from '@/lib/ai-recommender'
import type { RecommendationFull } from '@/lib/recommendations'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const VALID_PROVIDERS = new Set<string>(['openai', 'anthropic', 'gemini', 'custom'])

function todayUtcStart(): Date {
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  return d
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const userId = session.user.id

  const rl = rateLimit(`generate-ai:${userId}`, 5, 3_600_000)
  if (!rl.success) {
    return NextResponse.json(
      { error: '请求过于频繁，请稍后再试', code: 'RATE_LIMITED' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } }
    )
  }

  let body: { provider?: unknown; apiKey?: unknown; model?: unknown; baseUrl?: unknown }
  try {
    body = (await req.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const { provider, apiKey, model, baseUrl } = body
  if (typeof provider !== 'string' || !VALID_PROVIDERS.has(provider)) {
    return NextResponse.json({ error: 'Invalid provider' }, { status: 400 })
  }
  if (typeof apiKey !== 'string' || apiKey.trim() === '') {
    return NextResponse.json({ error: 'apiKey is required' }, { status: 400 })
  }

  const aiConfig: AiConfig = {
    provider: provider as AiProvider,
    apiKey: apiKey.trim(),
    model: typeof model === 'string' && model.trim() ? model.trim() : undefined,
    baseUrl: typeof baseUrl === 'string' && baseUrl.trim() ? baseUrl.trim() : undefined,
  }

  const topics = await db.topic.findMany({ where: { userId } })
  if (topics.length === 0) {
    return NextResponse.json({ error: '请先在设置中添加关注领域', code: 'NO_TOPICS' }, { status: 400 })
  }

  const results: RecommendationFull[] = []

  for (let i = 0; i < topics.length; i++) {
    const topic = topics[i]

    const alreadyToday = await db.recommendation.findFirst({
      where: { userId, topicId: topic.id, recommendedAt: { gte: todayUtcStart() } },
    })
    if (alreadyToday) continue

    // Respect arXiv rate limit between topics
    if (i > 0) {
      await new Promise((r) => setTimeout(r, 3000))
    }

    let candidates: ArxivSearchResult[]
    try {
      candidates = await searchArxivPapers(
        topic.arxivCategory,
        JSON.parse(topic.keywords) as string[],
        20
      )
    } catch (err) {
      console.error(
        `[generate-ai] arXiv search failed for topic ${topic.id}:`,
        err instanceof Error ? err.message : String(err)
      )
      continue
    }

    if (candidates.length === 0) continue

    let picked: AiPickResult
    try {
      picked = await pickBestPaper(
        topic.name,
        topic.arxivCategory,
        JSON.parse(topic.keywords) as string[],
        candidates,
        aiConfig
      )
    } catch (err) {
      console.error(
        `[generate-ai] AI pick failed for topic ${topic.id}:`,
        err instanceof Error ? err.message : String(err)
      )
      continue
    }

    let paper = await db.paper.findUnique({ where: { arxivId: picked.arxivId } })
    if (!paper) {
      const meta = candidates.find((c) => c.arxivId === picked.arxivId)
      if (!meta) continue
      paper = await db.paper.create({
        data: {
          title: meta.title,
          authors: JSON.stringify(meta.authors),
          abstract: meta.abstract,
          url: meta.url,
          arxivId: meta.arxivId,
          publishedAt: meta.publishedAt ? new Date(meta.publishedAt) : null,
        },
      })
    }

    const rec = await db.recommendation.create({
      data: {
        userId,
        paperId: paper.id,
        topicId: topic.id,
        score: 1.0,
        aiReasoning: picked.reasoning,
      },
      include: { paper: true, topic: true },
    })
    results.push(rec)
  }

  return NextResponse.json({ recommendations: results })
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/web/app/api/recommendations/generate-ai/route.ts
git commit -m "feat: add generate-ai API route"
```

---

## Task 7: Create AI settings card component

**Files:**
- Create: `apps/web/components/settings/ai-settings-card.tsx`

Note: The `components/settings/` directory does not yet exist — create it.

- [ ] **Step 1: Create the component**

```tsx
// apps/web/components/settings/ai-settings-card.tsx
'use client'

import { useEffect, useState } from 'react'
import { Bot, Eye, EyeOff } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'

type Provider = 'openai' | 'anthropic' | 'gemini' | 'custom'

interface AiSettings {
  useAI: boolean
  provider: Provider
  apiKey: string
  model: string
  baseUrl: string
}

const STORAGE_KEY = 'ai-recommendation-settings'

const PROVIDER_LABELS: Record<Provider, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic (Claude)',
  gemini: 'Google Gemini',
  custom: '自定义（兼容 OpenAI 格式）',
}

const DEFAULT_SETTINGS: AiSettings = {
  useAI: false,
  provider: 'openai',
  apiKey: '',
  model: '',
  baseUrl: '',
}

export function AiSettingsCard() {
  const [settings, setSettings] = useState<AiSettings>(DEFAULT_SETTINGS)
  const [showKey, setShowKey] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) setSettings(JSON.parse(raw) as AiSettings)
    } catch {
      // ignore parse errors
    }
  }, [])

  function update(patch: Partial<AiSettings>) {
    const next = { ...settings, ...patch }
    setSettings(next)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-primary" />
            <CardTitle className="text-base">AI 推荐</CardTitle>
          </div>
          <div className="flex items-center gap-2">
            {saved && <span className="text-xs text-muted-foreground">已保存</span>}
            <Switch
              checked={settings.useAI}
              onCheckedChange={(v) => update({ useAI: v })}
              aria-label="启用 AI 推荐"
            />
          </div>
        </div>
        <CardDescription>
          开启后，每日推荐将使用你指定的 AI 模型从 arXiv 候选论文中挑选并生成推荐理由。API Key 只存储在本地浏览器，不上传服务器。
        </CardDescription>
      </CardHeader>

      {settings.useAI && (
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ai-provider">AI 提供商</Label>
            <select
              id="ai-provider"
              value={settings.provider}
              onChange={(e) => update({ provider: e.target.value as Provider })}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {(Object.keys(PROVIDER_LABELS) as Provider[]).map((p) => (
                <option key={p} value={p}>{PROVIDER_LABELS[p]}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ai-api-key">API Key</Label>
            <div className="relative">
              <Input
                id="ai-api-key"
                type={showKey ? 'text' : 'password'}
                placeholder="sk-..."
                value={settings.apiKey}
                onChange={(e) => update({ apiKey: e.target.value })}
                className="pr-9"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ai-model">
              模型名称
              <span className="ml-1 text-xs text-muted-foreground">（可选，留空使用默认）</span>
            </Label>
            <Input
              id="ai-model"
              placeholder={
                settings.provider === 'openai'
                  ? 'gpt-4o-mini'
                  : settings.provider === 'anthropic'
                    ? 'claude-haiku-4-5-20251001'
                    : settings.provider === 'gemini'
                      ? 'gemini-2.0-flash'
                      : ''
              }
              value={settings.model}
              onChange={(e) => update({ model: e.target.value })}
            />
          </div>

          {settings.provider === 'custom' && (
            <div className="space-y-1.5">
              <Label htmlFor="ai-base-url">Base URL</Label>
              <Input
                id="ai-base-url"
                placeholder="https://api.example.com/v1"
                value={settings.baseUrl}
                onChange={(e) => update({ baseUrl: e.target.value })}
              />
            </div>
          )}
        </CardContent>
      )}
    </Card>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/web/components/settings/ai-settings-card.tsx
git commit -m "feat: add AI settings card component"
```

---

## Task 8: Add AI settings card to topics settings page

**Files:**
- Modify: `apps/web/app/settings/topics/page.tsx`

The `AiSettingsCard` must appear **unconditionally** (regardless of topic count) since it is independent of whether the user has topics.

- [ ] **Step 1: Add import**

Add after the existing imports:
```ts
import { AiSettingsCard } from '@/components/settings/ai-settings-card'
```

- [ ] **Step 2: Add card before the closing `</div>` of the outer wrapper**

The outer wrapper is `<div className="mx-auto max-w-3xl space-y-6">`. The `AiSettingsCard` must be placed as the last child of this div, outside all conditionals:

```tsx
      {/* Tip — conditional on topics existing */}
      {topics.length > 0 && (
        <p className="text-xs text-muted-foreground border-t pt-4">
          共 {topics.length} 个领域 · 每天凌晨 UTC 00:00 自动运行推荐
        </p>
      )}

      {/* AI Recommendation Settings — always visible */}
      <AiSettingsCard />
    </div>
```

- [ ] **Step 3: Commit**

```bash
git add apps/web/app/settings/topics/page.tsx
git commit -m "feat: add AI settings card to topics page"
```

---

## Task 9: Update GenerateButton to support AI mode

**Files:**
- Modify: `apps/web/components/recommendations/generate-button.tsx`

- [ ] **Step 1: Replace the component entirely**

```tsx
'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { RefreshCw, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

const STORAGE_KEY = 'ai-recommendation-settings'

interface AiSettings {
  useAI: boolean
  provider: string
  apiKey: string
  model?: string
  baseUrl?: string
}

function getAiSettings(): AiSettings | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as AiSettings) : null
  } catch {
    return null
  }
}

interface GenerateButtonProps {
  hasTopics: boolean
}

export function GenerateButton({ hasTopics }: GenerateButtonProps) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleGenerate() {
    if (!hasTopics) return
    setLoading(true)
    setError(null)

    try {
      const ai = getAiSettings()

      if (ai?.useAI) {
        if (!ai.apiKey.trim()) {
          setError('请先在「关注领域」设置页填写 API Key')
          return
        }
        const res = await fetch('/api/recommendations/generate-ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: ai.provider,
            apiKey: ai.apiKey,
            model: ai.model || undefined,
            baseUrl: ai.baseUrl || undefined,
          }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error((data as { error?: string }).error ?? 'Failed to generate')
      } else {
        const res = await fetch('/api/recommendations/generate', { method: 'POST' })
        const data = await res.json()
        if (!res.ok) throw new Error((data as { error?: string }).error ?? 'Failed to generate')
      }

      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button onClick={handleGenerate} disabled={loading || !hasTopics} variant="outline">
        {loading ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <RefreshCw className="mr-2 h-4 w-4" />
        )}
        {loading ? '生成中…' : '生成今日推荐'}
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/web/components/recommendations/generate-button.tsx
git commit -m "feat: update GenerateButton to support AI recommendation mode"
```

---

## Task 10: Show aiReasoning in recommendation card

**Files:**
- Modify: `apps/web/components/recommendations/recommendation-card.tsx`

- [ ] **Step 1: Add Sparkles to the lucide-react import**

Change the existing import line from:
```ts
import { BookmarkPlus, ThumbsDown, Loader2, ExternalLink, CheckCircle2 } from 'lucide-react'
```
to:
```ts
import { BookmarkPlus, ThumbsDown, Loader2, ExternalLink, CheckCircle2, Sparkles } from 'lucide-react'
```

- [ ] **Step 2: Add aiReasoning display in CardContent**

In the `<CardContent>` section, after the abstract `<p>` tag and before `{error && ...}`, add:

```tsx
{rec.aiReasoning && (
  <div className="flex items-start gap-1.5 rounded-md bg-primary/5 px-3 py-2 text-xs text-primary">
    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
    <span>{rec.aiReasoning}</span>
  </div>
)}
```

- [ ] **Step 3: Commit**

```bash
git add apps/web/components/recommendations/recommendation-card.tsx
git commit -m "feat: show AI reasoning in recommendation card"
```

---

## Task 11: Deploy and verify

- [ ] **Step 1: Push to GitHub**

```bash
git push origin main
```

- [ ] **Step 2: Wait for Vercel deployment**

Monitor at Vercel dashboard or run:
```bash
gh run list --repo qi722222/ScholarSip --limit 3
```

- [ ] **Step 3: Manual smoke test**
  1. Open https://scholar-sip-web.vercel.app/settings/topics
  2. Scroll to bottom — "AI 推荐" card should appear regardless of topic count
  3. Toggle ON, select a provider, enter an API Key
  4. Navigate to https://scholar-sip-web.vercel.app/recommend
  5. Click "生成今日推荐" — should call `/api/recommendations/generate-ai`
  6. Recommendations should appear with the AI reasoning badge
  7. Toggle AI OFF, generate again — should fall back to the original Python service
