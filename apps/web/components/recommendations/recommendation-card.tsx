'use client'

import { useState } from 'react'
import { BookmarkPlus, ThumbsDown, Loader2, ExternalLink, CheckCircle2, Sparkles } from 'lucide-react'
import type { RecommendationFull } from '@/lib/recommendations'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

interface RecommendationCardProps {
  recommendation: RecommendationFull
  onDismiss: (id: string) => void
}

export function RecommendationCard({ recommendation: rec, onDismiss }: RecommendationCardProps) {
  const { paper, topic } = rec
  const [adding, setAdding] = useState(false)
  const [dismissing, setDismissing] = useState(false)
  const [added, setAdded] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const scorePercent = Math.round(rec.score * 100)
  const abstract = paper.abstract.length > 240 ? paper.abstract.slice(0, 240) + '…' : paper.abstract
  const authors = (paper.authors as string[]).slice(0, 3).join(', ') + ((paper.authors as string[]).length > 3 ? ' 等' : '')

  async function handleAdd() {
    setAdding(true)
    setError(null)
    try {
      const res = await fetch(`/api/recommendations/${rec.id}/add`, { method: 'POST' })
      if (!res.ok) {
        const d = await res.json()
        throw new Error(d.error ?? 'Failed')
      }
      setAdded(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add')
    } finally {
      setAdding(false)
    }
  }

  async function handleDismiss() {
    setDismissing(true)
    setError(null)
    try {
      const res = await fetch(`/api/recommendations/${rec.id}/dismiss`, { method: 'POST' })
      if (!res.ok) {
        const d = await res.json()
        throw new Error(d.error ?? 'Failed')
      }
      onDismiss(rec.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to dismiss')
      setDismissing(false)
    }
  }

  return (
    <Card className="flex flex-col transition-shadow hover:shadow-md">
      <CardHeader className="pb-3">
        {/* Topic + score row */}
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <Badge variant="secondary" className="text-xs font-mono">
            {topic.arxivCategory}
          </Badge>
          <span className="text-xs text-muted-foreground">
            领域：{topic.name}
          </span>
          <div className="ml-auto flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground">相关度</span>
            <div className="flex items-center gap-1">
              <div className="h-1.5 w-16 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${scorePercent}%` }}
                />
              </div>
              <span className="text-xs font-medium tabular-nums">{scorePercent}%</span>
            </div>
          </div>
        </div>

        {/* Title */}
        <h3 className="font-semibold leading-snug">
          <a
            href={paper.url}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-primary transition-colors inline-flex items-start gap-1 group"
          >
            {paper.title}
            <ExternalLink className="h-3.5 w-3.5 mt-0.5 shrink-0 opacity-0 group-hover:opacity-60 transition-opacity" />
          </a>
        </h3>

        {/* Authors + date */}
        <div className="flex flex-wrap items-center gap-2">
          {authors && (
            <p className="text-xs text-muted-foreground line-clamp-1 flex-1">{authors}</p>
          )}
          {paper.publishedAt && (
            <span className="text-xs text-muted-foreground shrink-0">
              {new Date(paper.publishedAt).getFullYear()}
            </span>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4">
        {/* Abstract */}
        <p className="text-sm leading-relaxed text-muted-foreground flex-1">{abstract}</p>

        {rec.aiReasoning && (
          <div className="flex items-start gap-1.5 rounded-md bg-primary/5 px-3 py-2 text-xs text-primary">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{rec.aiReasoning}</span>
          </div>
        )}

        {error && <p className="text-xs text-destructive">{error}</p>}

        {/* Action buttons */}
        <div className="flex gap-2 pt-1">
          {added ? (
            <Button variant="outline" size="sm" className="flex-1 text-green-600" disabled>
              <CheckCircle2 className="mr-1.5 h-4 w-4" />
              已加入阅读列表
            </Button>
          ) : (
            <Button
              size="sm"
              className="flex-1"
              onClick={handleAdd}
              disabled={adding || dismissing}
            >
              {adding ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <BookmarkPlus className="mr-1.5 h-4 w-4" />
              )}
              加入阅读列表
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleDismiss}
            disabled={dismissing || adding}
            title="不感兴趣，不再推荐这篇论文"
          >
            {dismissing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ThumbsDown className="h-4 w-4" />
            )}
            <span className="sr-only sm:not-sr-only sm:ml-1.5">不感兴趣</span>
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
