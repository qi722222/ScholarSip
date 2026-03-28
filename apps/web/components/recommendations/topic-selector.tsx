'use client'

import { Layers } from 'lucide-react'

interface Topic {
  id: string
  name: string
  arxivCategory: string
}

interface TopicSelectorProps {
  topics: Topic[]
  selectedId: string | null
  onSelect: (id: string) => void
}

export function TopicSelector({ topics, selectedId, onSelect }: TopicSelectorProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-sm font-medium">
        <Layers className="h-4 w-4" />
        <span>选择关注领域</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {topics.map((topic) => (
          <button
            key={topic.id}
            onClick={() => onSelect(topic.id)}
            className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
              selectedId === topic.id
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-input bg-background hover:bg-accent hover:text-accent-foreground'
            }`}
          >
            {topic.name}
            <span className="ml-1.5 text-xs opacity-70">{topic.arxivCategory}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
