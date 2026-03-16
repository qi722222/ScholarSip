import Link from 'next/link'
import { Star, Calendar } from 'lucide-react'
import type { UserPaperFull } from '@/lib/papers'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { StatusBadge } from './status-badge'

interface PaperCardProps {
  userPaper: UserPaperFull
}

export function PaperCard({ userPaper }: PaperCardProps) {
  const { paper } = userPaper
  const authors = paper.authors.slice(0, 3).join(', ') + (paper.authors.length > 3 ? ' 等' : '')
  const abstract =
    paper.abstract.length > 160 ? paper.abstract.slice(0, 160) + '…' : paper.abstract

  return (
    <Link href={`/papers/${userPaper.id}`} className="block group">
      <Card className="h-full transition-shadow hover:shadow-md">
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold leading-snug line-clamp-2 group-hover:text-primary transition-colors">
              {paper.title}
            </h3>
            <StatusBadge status={userPaper.status} />
          </div>
          <p className="text-xs text-muted-foreground line-clamp-1">{authors}</p>
        </CardHeader>

        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground line-clamp-3">{abstract}</p>

          <div className="flex flex-wrap items-center gap-2">
            {/* Rating */}
            {userPaper.rating !== null && (
              <span className="flex items-center gap-0.5 text-xs text-amber-500">
                {Array.from({ length: userPaper.rating }).map((_, i) => (
                  <Star key={i} className="h-3 w-3 fill-current" />
                ))}
              </span>
            )}

            {/* Tags */}
            {userPaper.tags.slice(0, 3).map((tag) => (
              <Badge key={tag} variant="secondary" className="text-xs">
                {tag}
              </Badge>
            ))}
            {userPaper.tags.length > 3 && (
              <span className="text-xs text-muted-foreground">+{userPaper.tags.length - 3}</span>
            )}

            {/* Date */}
            {paper.publishedAt && (
              <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
                <Calendar className="h-3 w-3" />
                {new Date(paper.publishedAt).getFullYear()}
              </span>
            )}
          </div>
        </CardContent>
      </Card>
    </Link>
  )
}
