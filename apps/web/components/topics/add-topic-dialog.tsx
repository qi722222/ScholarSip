'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Loader2, X } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const ARXIV_CATEGORIES = [
  { value: 'cs.AI', label: 'cs.AI — 人工智能' },
  { value: 'cs.CL', label: 'cs.CL — 计算语言学 / NLP' },
  { value: 'cs.CV', label: 'cs.CV — 计算机视觉' },
  { value: 'cs.LG', label: 'cs.LG — 机器学习' },
  { value: 'cs.NE', label: 'cs.NE — 神经与进化计算' },
  { value: 'cs.RO', label: 'cs.RO — 机器人' },
  { value: 'cs.IR', label: 'cs.IR — 信息检索' },
  { value: 'cs.SE', label: 'cs.SE — 软件工程' },
  { value: 'cs.CR', label: 'cs.CR — 密码与安全' },
  { value: 'stat.ML', label: 'stat.ML — 统计机器学习' },
  { value: 'math.OC', label: 'math.OC — 优化与控制' },
  { value: 'eess.AS', label: 'eess.AS — 音频与语音处理' },
  { value: 'eess.IV', label: 'eess.IV — 图像与视频处理' },
  { value: 'q-bio.NC', label: 'q-bio.NC — 神经计算' },
  { value: 'physics.data-an', label: 'physics.data-an — 数据分析' },
]

export function AddTopicDialog() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [category, setCategory] = useState('cs.LG')
  const [kwInput, setKwInput] = useState('')
  const [keywords, setKeywords] = useState<string[]>([])

  function addKeyword(raw: string) {
    const kw = raw.trim().replace(/,$/, '').trim()
    if (kw && !keywords.includes(kw)) {
      setKeywords((prev) => [...prev, kw])
    }
    setKwInput('')
  }

  function removeKeyword(kw: string) {
    setKeywords((prev) => prev.filter((k) => k !== kw))
  }

  function reset() {
    setName('')
    setCategory('cs.LG')
    setKwInput('')
    setKeywords([])
    setError(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError('领域名称不能为空')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/topics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), arxivCategory: category, keywords }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to save')
      setOpen(false)
      reset()
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v)
        if (!v) reset()
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-1.5 h-4 w-4" />
          添加领域
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>添加关注领域</DialogTitle>
          <DialogDescription>
            设置领域名称、对应的 arXiv 分类和关键词，推荐系统每天据此为你抓取相关论文。
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {/* Name */}
          <div className="space-y-1.5">
            <Label htmlFor="topic-name">
              领域名称 <span className="text-destructive">*</span>
            </Label>
            <Input
              id="topic-name"
              placeholder="大语言模型"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>

          {/* arXiv category */}
          <div className="space-y-1.5">
            <Label htmlFor="topic-category">
              arXiv 分类 <span className="text-destructive">*</span>
            </Label>
            <select
              id="topic-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {ARXIV_CATEGORIES.map((c: { value: string; label: string }) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          {/* Keywords */}
          <div className="space-y-1.5">
            <Label htmlFor="topic-kw">关键词（按 Enter 或逗号添加）</Label>
            {/* Chip list */}
            {keywords.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pb-1">
                {keywords.map((kw: string) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 rounded-full border bg-secondary px-2.5 py-0.5 text-xs font-medium"
                  >
                    {kw}
                    <button
                      type="button"
                      onClick={() => removeKeyword(kw)}
                      className="rounded-full hover:text-destructive"
                      aria-label={`删除关键词 ${kw}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <Input
              id="topic-kw"
              placeholder="LLM, transformer, RLHF"
              value={kwInput}
              onChange={(e) => {
                const val = e.target.value
                if (val.includes(',') || val.includes('，')) {
                  val.split(/[,，]/).forEach((part) => addKeyword(part))
                } else {
                  setKwInput(val)
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addKeyword(kwInput)
                }
              }}
              onBlur={() => kwInput.trim() && addKeyword(kwInput)}
            />
            <p className="text-xs text-muted-foreground">
              关键词会同时用于 arXiv 搜索过滤和相关度排序
            </p>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
