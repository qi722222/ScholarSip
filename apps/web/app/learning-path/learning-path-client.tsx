'use client'

import { useState } from 'react'
import { Search, Loader2, MapPin, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PathResult } from '@/components/learning-path/path-result'
import type { LearningPathFull } from '@/lib/learning-path'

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

interface HistoryItem {
  id: string
  query: string
  summary: string
  createdAt: string
  _count: { papers: number }
}

interface LearningPathClientProps {
  initialHistory: HistoryItem[]
}

export function LearningPathClient({ initialHistory }: LearningPathClientProps) {
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [currentPath, setCurrentPath] = useState<LearningPathFull | null>(null)
  const [history, setHistory] = useState<HistoryItem[]>(initialHistory)
  const [loadingPathId, setLoadingPathId] = useState<string | null>(null)

  async function handleGenerate() {
    if (!query.trim()) return

    const ai = getAiSettings()
    if (!ai?.useAI || !ai.apiKey?.trim()) {
      setError('请先在「每日推荐」页面底部的 AI 设置中启用 AI 并填写 API Key')
      return
    }

    setLoading(true)
    setError(null)
    setCurrentPath(null)

    try {
      const res = await fetch('/api/learning-path/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: query.trim(),
          provider: ai.provider,
          apiKey: ai.apiKey,
          model: ai.model || undefined,
          baseUrl: ai.baseUrl || undefined,
        }),
      })

      let data: { error?: string; learningPath?: LearningPathFull }
      try {
        data = (await res.json()) as typeof data
      } catch {
        throw new Error(res.status === 504 ? '生成超时，请稍后重试' : '服务器错误，请稍后重试')
      }

      if (!res.ok) throw new Error(data.error ?? '生成失败')

      if (data.learningPath) {
        setCurrentPath(data.learningPath)
        // Add to history
        setHistory((prev) => [
          {
            id: data.learningPath!.id,
            query: data.learningPath!.query,
            summary: data.learningPath!.summary,
            createdAt: String(data.learningPath!.createdAt),
            _count: { papers: data.learningPath!.papers.length },
          },
          ...prev,
        ])
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  async function handleLoadPath(pathId: string) {
    setLoadingPathId(pathId)
    setError(null)
    try {
      const res = await fetch(`/api/learning-path/detail?id=${pathId}`)
      const data = (await res.json()) as { error?: string; learningPath?: LearningPathFull }
      if (!res.ok) throw new Error(data.error ?? '加载失败')
      if (data.learningPath) {
        setCurrentPath(data.learningPath)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoadingPathId(null)
    }
  }

  async function handleDelete(pathId: string) {
    try {
      await fetch(`/api/learning-path/detail?id=${pathId}`, { method: 'DELETE' })
      setHistory((prev) => prev.filter((h) => h.id !== pathId))
      if (currentPath?.id === pathId) {
        setCurrentPath(null)
      }
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-6">
      {/* Search input */}
      <div className="space-y-2">
        <div className="flex gap-2">
          <Input
            placeholder="输入研究方向，如 Video Inpainting、Vision Transformer..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !loading) handleGenerate() }}
            disabled={loading}
          />
          <Button onClick={handleGenerate} disabled={loading || !query.trim()}>
            {loading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Search className="mr-2 h-4 w-4" />
            )}
            {loading ? '生成中…' : '生成路径'}
          </Button>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>

      {/* Current path result */}
      {currentPath && <PathResult path={currentPath} />}

      {/* History */}
      {history.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-muted-foreground">历史路径</h3>
          <div className="grid gap-2">
            {history.map((h) => (
              <div
                key={h.id}
                className={`flex items-center justify-between rounded-lg border px-4 py-3 transition-colors hover:bg-muted/50 ${
                  currentPath?.id === h.id ? 'border-primary bg-muted/30' : ''
                }`}
              >
                <button
                  type="button"
                  className="flex flex-1 items-center gap-3 text-left"
                  onClick={() => handleLoadPath(h.id)}
                  disabled={loadingPathId === h.id}
                >
                  <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{h.query}</p>
                    <p className="text-xs text-muted-foreground">
                      {h._count.papers} 篇论文 · {new Date(h.createdAt).toLocaleDateString('zh-CN')}
                    </p>
                  </div>
                  {loadingPathId === h.id && <Loader2 className="h-4 w-4 animate-spin" />}
                </button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0 text-muted-foreground hover:text-destructive"
                  onClick={() => handleDelete(h.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty state */}
      {!currentPath && history.length === 0 && !loading && (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-20 text-center">
          <MapPin className="mb-3 h-10 w-10 text-muted-foreground/50" />
          <p className="font-medium">输入一个研究方向，开始探索</p>
          <p className="mt-1 text-sm text-muted-foreground">
            系统将生成一条包含 5-8 篇关键论文的结构化阅读路径
          </p>
        </div>
      )}
    </div>
  )
}
