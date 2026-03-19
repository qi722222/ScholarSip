'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import type { ArxivPaper } from '@/lib/arxiv'
import type { ReadingStatus } from '@/lib/papers'

const STATUS_OPTIONS: { value: ReadingStatus; label: string }[] = [
  { value: 'WANT_READ', label: '想读' },
  { value: 'READING', label: '在读' },
  { value: 'READ', label: '已读' },
]

// ─── ArXiv tab ────────────────────────────────────────────────────────────────

function ArxivForm() {
  const router = useRouter()
  const [url, setUrl] = useState('')
  const [parsing, setParsing] = useState(false)
  const [parseError, setParseError] = useState<string | null>(null)
  const [parsed, setParsed] = useState<ArxivPaper | null>(null)
  const [status, setStatus] = useState<ReadingStatus>('WANT_READ')
  const [tags, setTags] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  async function handleParse() {
    setParsing(true)
    setParseError(null)
    setParsed(null)
    try {
      const res = await fetch('/api/papers/parse-arxiv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Parse failed')
      setParsed(data.paper as ArxivPaper)
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Failed to parse URL')
    } finally {
      setParsing(false)
    }
  }

  async function handleSave() {
    if (!parsed) return
    setSaving(true)
    setSaveError(null)
    try {
      const res = await fetch('/api/papers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...parsed,
          status,
          tags: tags
            .split(/[,，]/)
            .map((t) => t.trim())
            .filter(Boolean),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Save failed')
      router.push(`/papers/${(data.userPaper as { id: string }).id}`)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* URL input */}
      <div className="space-y-1.5">
        <Label htmlFor="arxiv-url">arXiv 链接或 ID</Label>
        <div className="flex gap-2">
          <Input
            id="arxiv-url"
            placeholder="https://arxiv.org/abs/2301.07041"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !parsing && handleParse()}
          />
          <Button onClick={handleParse} disabled={!url.trim() || parsing}>
            {parsing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            解析
          </Button>
        </div>
        {parseError && <p className="text-sm text-destructive">{parseError}</p>}
      </div>

      {/* Preview */}
      {parsed && (
        <Card className="bg-muted/40">
          <CardContent className="pt-4 space-y-2">
            <h3 className="font-semibold leading-snug">{parsed.title}</h3>
            <p className="text-sm text-muted-foreground">{parsed.authors.join(', ')}</p>
            <p className="text-sm line-clamp-4">{parsed.abstract}</p>
          </CardContent>
        </Card>
      )}

      {parsed && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Status */}
            <div className="space-y-1.5">
              <Label htmlFor="arxiv-status">状态</Label>
              <select
                id="arxiv-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ReadingStatus)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {STATUS_OPTIONS.map((o: { value: ReadingStatus; label: string }) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Tags */}
            <div className="space-y-1.5">
              <Label htmlFor="arxiv-tags">标签（逗号分隔，支持中英文）</Label>
              <Input
                id="arxiv-tags"
                placeholder="deep-learning, nlp, transformer"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
              />
            </div>
          </div>

          {saveError && <p className="text-sm text-destructive">{saveError}</p>}

          <Button onClick={handleSave} disabled={saving} className="w-full">
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            保存到文库
          </Button>
        </>
      )}
    </div>
  )
}

// ─── Manual form ──────────────────────────────────────────────────────────────

function ManualForm() {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fields, setFields] = useState({
    title: '',
    authors: '',
    abstract: '',
    url: '',
    publishedAt: '',
    status: 'WANT_READ' as ReadingStatus,
    tags: '',
  })

  function set(key: keyof typeof fields, value: string) {
    setFields((prev) => ({ ...prev, [key]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!fields.title.trim() || !fields.url.trim()) {
      setError('标题和链接为必填项')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/papers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: fields.title.trim(),
          authors: fields.authors
            .split(/[,，]/)
            .map((a) => a.trim())
            .filter(Boolean),
          abstract: fields.abstract.trim(),
          url: fields.url.trim(),
          publishedAt: fields.publishedAt || null,
          status: fields.status,
          tags: fields.tags
            .split(/[,，]/)
            .map((t) => t.trim())
            .filter(Boolean),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Save failed')
      router.push(`/papers/${(data.userPaper as { id: string }).id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="title">
          标题 <span className="text-destructive">*</span>
        </Label>
        <Input
          id="title"
          value={fields.title}
          onChange={(e) => set('title', e.target.value)}
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="authors">作者（逗号分隔）</Label>
        <Input
          id="authors"
          placeholder="Vaswani, Shazeer, Parmar, ..."
          value={fields.authors}
          onChange={(e) => set('authors', e.target.value)}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="abstract">摘要</Label>
        <Textarea
          id="abstract"
          rows={4}
          value={fields.abstract}
          onChange={(e) => set('abstract', e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="url">
            链接 <span className="text-destructive">*</span>
          </Label>
          <Input
            id="url"
            type="url"
            placeholder="https://arxiv.org/abs/..."
            value={fields.url}
            onChange={(e) => set('url', e.target.value)}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="publishedAt">发表日期</Label>
          <Input
            id="publishedAt"
            type="date"
            value={fields.publishedAt}
            onChange={(e) => set('publishedAt', e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="manual-status">状态</Label>
          <select
            id="manual-status"
            value={fields.status}
            onChange={(e) => set('status', e.target.value)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {STATUS_OPTIONS.map((o: { value: ReadingStatus; label: string }) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="manual-tags">标签（逗号分隔，支持中英文）</Label>
          <Input
            id="manual-tags"
            placeholder="deep-learning, cv"
            value={fields.tags}
            onChange={(e) => set('tags', e.target.value)}
          />
        </div>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <Button type="submit" disabled={saving} className="w-full">
        {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        保存到文库
      </Button>
    </form>
  )
}

// ─── Root export ──────────────────────────────────────────────────────────────

export function AddPaperForm() {
  return (
    <Tabs defaultValue="arxiv">
      <TabsList className="mb-6">
        <TabsTrigger value="arxiv">arXiv 链接</TabsTrigger>
        <TabsTrigger value="manual">手动填写</TabsTrigger>
      </TabsList>

      <TabsContent value="arxiv">
        <ArxivForm />
      </TabsContent>

      <TabsContent value="manual">
        <ManualForm />
      </TabsContent>
    </Tabs>
  )
}
