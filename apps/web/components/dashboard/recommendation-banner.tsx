import Link from 'next/link'
import { Sparkles, ArrowRight, Settings } from 'lucide-react'

interface RecommendationBannerProps {
  topicCount: number
  unreadRecCount: number
}

/**
 * Contextual banner shown at the top of the dashboard.
 *
 * States:
 *  - topicCount === 0          → hidden (user hasn't set up topics yet)
 *  - topicCount > 0, recs > 0  → primary: "N 篇推荐已就绪"
 *  - topicCount > 0, recs === 0 → muted: "今日推荐还未生成"
 */
export function RecommendationBanner({ topicCount, unreadRecCount }: RecommendationBannerProps) {
  if (topicCount === 0) return null

  if (unreadRecCount > 0) {
    return (
      <Link
        href="/recommend"
        className="group flex items-center justify-between gap-3 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 transition-colors hover:bg-primary/10"
      >
        <div className="flex items-center gap-2.5">
          <Sparkles className="h-4 w-4 shrink-0 text-primary" />
          <div>
            <span className="text-sm font-medium text-primary">今日推荐已就绪</span>
            <span className="ml-2 text-sm text-muted-foreground">
              {unreadRecCount} 篇论文等待你 · 来自 {topicCount} 个关注领域
            </span>
          </div>
        </div>
        <ArrowRight className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-0.5" />
      </Link>
    )
  }

  return (
    <Link
      href="/recommend"
      className="group flex items-center justify-between gap-3 rounded-lg border border-dashed px-4 py-3 text-muted-foreground transition-colors hover:border-border hover:text-foreground"
    >
      <div className="flex items-center gap-2.5">
        <Settings className="h-4 w-4 shrink-0" />
        <span className="text-sm">
          今日推荐还未生成 · 前往每日推荐页面生成
        </span>
      </div>
      <ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
    </Link>
  )
}
