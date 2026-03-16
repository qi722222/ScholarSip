import type { ReadingStatus } from '@prisma/client'
import { Badge } from '@/components/ui/badge'

const STATUS_LABEL: Record<ReadingStatus, string> = {
  WANT_READ: '想读',
  READING: '在读',
  READ: '已读',
}

const STATUS_VARIANT: Record<ReadingStatus, 'want_read' | 'reading' | 'read'> = {
  WANT_READ: 'want_read',
  READING: 'reading',
  READ: 'read',
}

interface StatusBadgeProps {
  status: ReadingStatus
}

export function StatusBadge({ status }: StatusBadgeProps) {
  return <Badge variant={STATUS_VARIANT[status]}>{STATUS_LABEL[status]}</Badge>
}
