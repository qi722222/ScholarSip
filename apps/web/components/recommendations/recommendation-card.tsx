'use client'

import { useState } from 'react'
import { BookmarkPlus, ThumbsDown, Loader2, ExternalLink, CheckCircle2, Sparkles, BookOpen, Zap, ArrowRight } from 'lucide-react'
import type { RecommendationFull } from '@/lib/recommendations'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

const PAPER_TYPE_CONFIG: Record<string, { label: string; color: string; icon: typeof BookOpen }> = {
  foundational: { label: '经典基石', color: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400', icon: BookOpen },
  cutting_edge: { label: '前沿顶会', color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400', icon: Zap },
  transitional: { label: '中间过渡', color: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400', icon: ArrowRight },
}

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

  const abstract = paper.abstract.length > 240 ? paper.abstract.slice(0, 240) + '...' : paper.abstract
  const authors = (paper.authors as string[]).slice(0, 3).join(', ') + ((paper.authors as string[]).length > 3 ? ' 等' : '')

  const paperType = (rec as RecommendationFull & { paperType?: string }).paperType
  const typeConfig = paperType ? PAPER_TYPE_CONFIG[paperType] : null
  const TypeIcon = typeConfig?.icon ?? BookOpen

  // Display citation count and venue from paper if available
  const citationCount = (paper as typeof paper & { citationCount?: number | null }).citationCount
  const venue = (paper as typeof paper & { venue?: string | null }).venue
  const year = (paper as typeof paper & { year?: number | null }).year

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
        {/* Type badge + topic row */}
        <div className="flex flex-wrap items-center gap-2 mb-1">
          {typeConfig && (
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${typeConfig.color}`}>
              <TypeIcon className="h-3 w-3" />
              {typeConfig.label}
            </span>
          )}
          <Badge variant="secondary" className="text-xs font-mono">
            {topic.arxivCategory}
          </Badge>
          {venue && (
            <span className="text-xs font-medium text-muted-foreground">
              {venue}
            </span>
          )}
          <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
            {citationCount != null && citationCount > 0 && (
              <span>引用 {citationCount.toLocaleString()}</span>
            )}
            {(year ?? (paper.publishedAt ? new Date(paper.publishedAt).getFullYear() : null)) && (
              <span>{year ?? new Date(paper.publishedAt!).getFullYear()}</span>
            )}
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

        {/* Authors */}
        {authors && (
          <p className="text-xs text-muted-foreground line-clamp-1">{authors}</p>
        )}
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
            title="不感兴趣"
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
