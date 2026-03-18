import { Badge } from '@/components/ui/badge'

const STATUS_LABEL: Record<string, string> = {
  WANT_READ: '想读',
  READING: '在读',
  READ: '已读',
}

const STATUS_VARIANT: Record<string, 'want_read' | 'reading' | 'read'> = {
  WANT_READ: 'want_read',
  READING: 'reading',
  READ: 'read',
}

interface StatusBadgeProps {
  status: string
}

export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <Badge variant={STATUS_VARIANT[status] ?? 'want_read'}>
      {STATUS_LABEL[status] ?? status}
    </Badge>
  )
}
