'use client'

import { MapPin, ArrowRight } from 'lucide-react'
import type { LearningPathFull } from '@/lib/learning-path'
import { PathPaperCard } from './path-paper-card'

interface PathResultProps {
  path: LearningPathFull
}

export function PathResult({ path }: PathResultProps) {
  const corePapers = path.papers.filter((p) => p.isCore)
  const extendedPapers = path.papers.filter((p) => !p.isCore)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <MapPin className="h-5 w-5 text-primary" />
          <h2 className="text-xl font-bold">{path.query}</h2>
        </div>
        <p className="text-sm text-muted-foreground">{path.summary}</p>
      </div>

      {/* Reading order hint */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg border bg-muted/50 px-4 py-3 text-sm">
        <span className="mr-1 font-medium">推荐阅读顺序：</span>
        {corePapers.map((p, i) => (
          <span key={p.orderIndex} className="flex items-center gap-1">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
              {p.orderIndex}
            </span>
            {i < corePapers.length - 1 && <ArrowRight className="h-3 w-3 text-muted-foreground" />}
          </span>
        ))}
      </div>

      {/* Core papers */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-muted-foreground">核心主线</h3>
        {corePapers.map((item) => (
          <PathPaperCard key={item.orderIndex} item={item} />
        ))}
      </div>

      {/* Extended papers */}
      {extendedPapers.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-muted-foreground">扩展阅读</h3>
          {extendedPapers.map((item) => (
            <PathPaperCard key={item.orderIndex} item={item} />
          ))}
        </div>
      )}
    </div>
  )
}
