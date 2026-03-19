'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Trash2, Loader2, Tag, Pencil, X } from 'lucide-react'
import type { Topic } from '@/lib/topics'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'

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

interface TopicCardProps {
  topic: Topic
}

export function TopicCard({ topic }: TopicCardProps) {
  const router = useRouter()
  const [confirm, setConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Edit dialog state
  const [editOpen, setEditOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [name, setName] = useState(topic.name)
  const [category, setCategory] = useState(topic.arxivCategory)
  const [keywords, setKeywords] = useState<string[]>(topic.keywords)
  const [kwInput, setKwInput] = useState('')

  function openEdit() {
    setName(topic.name)
    setCategory(topic.arxivCategory)
    setKeywords(topic.keywords)
    setKwInput('')
    setEditError(null)
    setEditOpen(true)
  }

  function addKeyword(raw: string) {
    const kw = raw.trim().replace(/,$/, '').trim()
    if (kw && !keywords.includes(kw)) setKeywords((prev) => [...prev, kw])
    setKwInput('')
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) { setEditError('领域名称不能为空'); return }
    setSaving(true)
    setEditError(null)
    try {
      const res = await fetch(`/api/topics/${topic.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), arxivCategory: category, keywords }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to save')
      setEditOpen(false)
      router.refresh()
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    setDeleting(true)
    setError(null)
    try {
      const res = await fetch(`/api/topics/${topic.id}`, { method: 'DELETE' })
      if (!res.ok) {
        const d = await res.json()
        throw new Error(d.error ?? 'Delete failed')
      }
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete')
      setDeleting(false)
    }
  }

  return (
    <>
      <Card className="relative flex flex-col gap-0">
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-2">
            <CardTitle className="text-base leading-snug">{topic.name}</CardTitle>
            <Badge variant="secondary" className="shrink-0 font-mono text-xs">
              {topic.arxivCategory}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="flex flex-1 flex-col justify-between gap-3">
          {(topic.keywords as string[]).length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {(topic.keywords as string[]).map((kw: string) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs text-muted-foreground"
                >
                  <Tag className="h-2.5 w-2.5" />
                  {kw}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">暂无关键词</p>
          )}

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={openEdit}>
              <Pencil className="mr-1 h-3.5 w-3.5" />
              编辑
            </Button>
            {confirm ? (
              <>
                <Button variant="destructive" size="sm" onClick={handleDelete} disabled={deleting}>
                  {deleting && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                  确认删除
                </Button>
                <Button variant="outline" size="sm" onClick={() => setConfirm(false)} disabled={deleting}>
                  取消
                </Button>
              </>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground hover:text-destructive"
                onClick={() => setConfirm(true)}
              >
                <Trash2 className="mr-1 h-3.5 w-3.5" />
                删除
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Edit dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>编辑关注领域</DialogTitle>
            <DialogDescription>修改领域名称、arXiv 分类和关键词。</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-name">领域名称 <span className="text-destructive">*</span></Label>
              <Input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-category">arXiv 分类 <span className="text-destructive">*</span></Label>
              <select
                id="edit-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {ARXIV_CATEGORIES.map((c: { value: string; label: string }) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-kw">关键词（按 Enter 或逗号添加）</Label>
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
                        onClick={() => setKeywords((prev) => prev.filter((k) => k !== kw))}
                        className="rounded-full hover:text-destructive"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <Input
                id="edit-kw"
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
            </div>

            {editError && <p className="text-sm text-destructive">{editError}</p>}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>取消</Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                保存
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
