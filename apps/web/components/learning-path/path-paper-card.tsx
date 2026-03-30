'use client'

import { BookOpen, Zap, ArrowUpRight, Trophy, ExternalLink } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import type { LearningPathPaperItem, PaperRole } from '@/lib/learning-path'

const ROLE_CONFIG: Record<PaperRole, { label: string; color: string; icon: typeof BookOpen }> = {
  foundational: { label: '奠基工作', color: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300', icon: BookOpen },
  breakthrough: { label: '关键突破', color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300', icon: Zap },
  improvement: { label: '方法改进', color: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300', icon: ArrowUpRight },
  sota: { label: '当前 SOTA', color: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300', icon: Trophy },
}

interface PathPaperCardProps {
  item: LearningPathPaperItem
}

export function PathPaperCard({ item }: PathPaperCardProps) {
  const roleConf = ROLE_CONFIG[item.role] ?? ROLE_CONFIG.improvement
  const Icon = roleConf.icon
  const authors = (() => {
    const arr = item.paper.authors
    return arr.length > 3 ? `${arr.slice(0, 3).join(', ')} 等` : arr.join(', ')
  })()

  return (
    <Card className={`relative ${item.isCore ? 'border-l-4 border-l-primary' : 'opacity-80'}`}>
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          {/* Order number */}
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
            {item.orderIndex}
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            {/* Title + link */}
            <div className="flex items-start gap-2">
              <h3 className="flex-1 text-sm font-semibold leading-snug">
                {item.paper.title}
              </h3>
              <a
                href={item.paper.url}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 text-muted-foreground hover:text-primary"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>

            {/* Meta */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>{authors}</span>
              {item.paper.year && <span>{item.paper.year}</span>}
              {item.paper.venue && <span>{item.paper.venue}</span>}
              {item.paper.citationCount != null && (
                <span>引用 {item.paper.citationCount}</span>
              )}
            </div>

            {/* Badges */}
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className={roleConf.color}>
                <Icon className="mr-1 h-3 w-3" />
                {roleConf.label}
              </Badge>
              {!item.isCore && (
                <Badge variant="outline" className="text-xs">
                  扩展阅读
                </Badge>
              )}
            </div>

            {/* Reason */}
            <p className="text-sm text-muted-foreground">{item.reason}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
