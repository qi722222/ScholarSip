'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Star, Loader2, X, Plus, Trash2, ExternalLink, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import type { UserPaperFull } from '@/lib/papers'
import type { ReadingStatus } from '@/lib/papers'

const STATUS_OPTIONS: { value: ReadingStatus; label: string }[] = [
  { value: 'WANT_READ', label: '想读' },
  { value: 'READING', label: '在读' },
  { value: 'READ', label: '已读' },
]

interface PaperDetailEditorProps {
  userPaper: UserPaperFull
}

export function PaperDetailEditor({ userPaper }: PaperDetailEditorProps) {
  const router = useRouter()
  const [status, setStatus] = useState<ReadingStatus>(userPaper.status as ReadingStatus)
  const [rating, setRating] = useState<number | null>(userPaper.rating)
  const [hoverRating, setHoverRating] = useState<number | null>(null)
  const [notes, setNotes] = useState(userPaper.notes ?? '')
  const [tags, setTags] = useState<string[]>(userPaper.tags)
  const [tagInput, setTagInput] = useState('')
  const [saving, setSaving] = useState<'status' | 'rating' | 'notes' | 'tags' | null>(null)
  const [notesSaved, setNotesSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  async function patch(data: Record<string, unknown>, field: typeof saving) {
    setSaving(field)
    setError(null)
    try {
      const res = await fetch(`/api/papers/${userPaper.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (!res.ok) {
        const d = await res.json()
        throw new Error(d.error ?? 'Update failed')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(null)
    }
  }

  async function handleStatusChange(newStatus: ReadingStatus) {
    setStatus(newStatus)
    await patch({ status: newStatus }, 'status')
  }

  async function handleRatingClick(star: number) {
    const newRating = rating === star ? null : star
    setRating(newRating)
    await patch({ rating: newRating }, 'rating')
  }

  async function handleSaveNotes() {
    await patch({ notes: notes || null }, 'notes')
    setNotesSaved(true)
    setTimeout(() => setNotesSaved(false), 2000)
  }

  function handleAddTag(raw = tagInput) {
    const parts = raw.split(/[,，]/).map((t) => t.trim()).filter((t) => t && !tags.includes(t))
    if (parts.length === 0) { setTagInput(''); return }
    const newTags = [...tags, ...parts]
    setTags(newTags)
    setTagInput('')
    patch({ tags: newTags }, 'tags')
  }

  function handleRemoveTag(tag: string) {
    const newTags = tags.filter((t) => t !== tag)
    setTags(newTags)
    patch({ tags: newTags }, 'tags')
  }

  async function handleDelete() {
    setDeleting(true)
    try {
      const res = await fetch(`/api/papers/${userPaper.id}`, { method: 'DELETE' })
      if (!res.ok) {
        const d = await res.json()
        throw new Error(d.error ?? 'Delete failed')
      }
      router.push('/dashboard')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete')
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-md border border-destructive/50 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Status */}
      <div className="space-y-2">
        <Label>阅读状态</Label>
        <div className="flex gap-2 flex-wrap">
          {STATUS_OPTIONS.map((o: { value: ReadingStatus; label: string }) => (
            <Button
              key={o.value}
              size="sm"
              variant={status === o.value ? 'default' : 'outline'}
              disabled={saving === 'status'}
              onClick={() => handleStatusChange(o.value)}
            >
              {saving === 'status' && status === o.value && (
                <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
              )}
              {o.label}
            </Button>
          ))}
        </div>
      </div>

      <Separator />

      {/* Rating */}
      <div className="space-y-2">
        <Label>评分</Label>
        <div
          className="flex gap-1"
          onMouseLeave={() => setHoverRating(null)}
        >
          {[1, 2, 3, 4, 5].map((star) => {
            const filled = (hoverRating ?? rating ?? 0) >= star
            return (
              <button
                key={star}
                type="button"
                className="p-0.5 focus-visible:outline-none"
                onMouseEnter={() => setHoverRating(star)}
                onClick={() => handleRatingClick(star)}
                disabled={saving === 'rating'}
                aria-label={`${star} 星`}
              >
                <Star
                  className={`h-6 w-6 transition-colors ${
                    filled ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground'
                  }`}
                />
              </button>
            )
          })}
          {rating !== null && (
            <button
              type="button"
              className="ml-1 text-xs text-muted-foreground hover:text-foreground"
              onClick={() => handleRatingClick(rating)}
            >
              清除
            </button>
          )}
        </div>
      </div>

      <Separator />

      {/* Tags */}
      <div className="space-y-2">
        <Label>标签</Label>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {tags.map((tag: string) => (
            <Badge key={tag} variant="secondary" className="gap-1 pl-2.5">
              {tag}
              <button
                type="button"
                onClick={() => handleRemoveTag(tag)}
                className="rounded-full hover:bg-muted"
                aria-label={`删除标签 ${tag}`}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
        <div className="flex gap-2">
          <Input
            placeholder="添加标签…"
            value={tagInput}
            onChange={(e) => {
              const val = e.target.value
              if (val.includes(',') || val.includes('，')) {
                handleAddTag(val)
              } else {
                setTagInput(val)
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                handleAddTag()
              }
            }}
            className="h-8 text-sm"
          />
          <Button size="sm" variant="outline" onClick={() => handleAddTag()} disabled={!tagInput.trim()}>
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <Separator />

      {/* Notes */}
      <div className="space-y-2">
        <Label htmlFor="notes">笔记（支持 Markdown）</Label>
        <Textarea
          id="notes"
          rows={8}
          placeholder="写下你的阅读笔记、想法…"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="font-mono text-sm"
        />
        <Button
          size="sm"
          onClick={handleSaveNotes}
          disabled={saving === 'notes'}
          variant={notesSaved ? 'default' : 'outline'}
          className={notesSaved ? 'bg-green-600 hover:bg-green-600 text-white transition-colors' : 'transition-colors'}
        >
          {saving === 'notes'
            ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            : notesSaved
            ? <Check className="mr-1.5 h-3.5 w-3.5" />
            : null}
          {notesSaved ? '已保存' : '保存笔记'}
        </Button>
      </div>

      <Separator />

      {/* External link + delete */}
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
        <Button variant="outline" size="sm" asChild>
          <a href={userPaper.paper.url} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
            在 arXiv 查看原文
          </a>
        </Button>

        {showDeleteConfirm ? (
          <div className="flex gap-2">
            <Button
              variant="destructive"
              size="sm"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              确认删除
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowDeleteConfirm(false)}
            >
              取消
            </Button>
          </div>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={() => setShowDeleteConfirm(true)}
          >
            <Trash2 className="mr-1.5 h-3.5 w-3.5" />
            从文库移除
          </Button>
        )}
      </div>
    </div>
  )
}
