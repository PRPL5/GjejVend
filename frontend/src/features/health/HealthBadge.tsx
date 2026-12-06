import { useQuery } from '@tanstack/react-query'
import { getHealth } from '@/api/client'
import { StatusDot } from '@/components/Feedback'

export function HealthBadge() {
  const { data, isError, isPending } = useQuery({ queryKey: ['health'], queryFn: getHealth })
  const label = isPending ? 'checking…' : isError ? 'API offline' : `API ${data}`
  return (
    <StatusDot tone={isPending ? 'muted' : isError ? 'danger' : 'available'}>{label}</StatusDot>
  )
}
