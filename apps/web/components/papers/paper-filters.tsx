'use client'

import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import type { ReadingStatus } from '@/lib/papers'

const STATUS_OPTIONS: { value: ReadingStatus | 'ALL'; label: string }[] = [
  { value: 'ALL', label: '全部' },
  { value: 'WANT_READ', label: '想读' },
  { value: 'READING', label: '在读' },
  { value: 'READ', label: '已读' },
]

interface PaperFiltersProps {
  allTags: string[]
  currentStatus: string | null
  currentTag: string | null
  currentQ: string | null
  totalCount: number
}

export function PaperFilters({
  allTags,
  currentStatus,
  currentTag,
  currentQ,
  totalCount,
}: PaperFiltersProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  function updateParam(key: string, value: string | null) {
    const params = new URLSearchParams(searchParams.toString())
    if (value) {
      params.set(key, value)
    } else {
      params.delete(key)
    }
    router.push(`${pathname}?${params.toString()}`)
  }

  function handleSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const q = (e.currentTarget.elements.namedItem('q') as HTMLInputElement).value.trim()
    updateParam('q', q || null)
  }

  return (
    <div className="space-y-3">
      {/* Search */}
      <form onSubmit={handleSearch} className="relative flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            placeholder="搜索标题、摘要…"
            defaultValue={currentQ ?? ''}
            className="pl-9"
          />
        </div>
        <Button type="submit" variant="secondary">
          搜索
        </Button>
        {currentQ && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => updateParam('q', null)}
            title="清除搜索"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </form>

      {/* Status tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {STATUS_OPTIONS.map(({ value, label }) => {
          const active = value === 'ALL' ? !currentStatus : currentStatus === value
          return (
            <Button
              key={value}
              variant={active ? 'default' : 'outline'}
              size="sm"
              onClick={() => updateParam('status', value === 'ALL' ? null : value)}
            >
              {label}
            </Button>
          )
        })}

        <span className="ml-auto text-sm text-muted-foreground">{totalCount} 篇</span>
      </div>

      {/* Tag chips */}
      {allTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {allTags.map((tag: string) => {
            const active = currentTag === tag
            return (
              <Badge
                key={tag}
                variant={active ? 'default' : 'outline'}
                className="cursor-pointer select-none"
                onClick={() => updateParam('tag', active ? null : tag)}
              >
                {tag}
                {active && <X className="ml-1 h-2.5 w-2.5" />}
              </Badge>
            )
          })}
        </div>
      )}
    </div>
  )
}
