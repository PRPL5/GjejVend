import { CircleAlert, Inbox, type LucideIcon } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { errorMessage } from '@/lib/errorMessage'
import { toast } from '@/lib/toast'

export type Tone = 'available' | 'warning' | 'danger' | 'muted' | 'ink'

const dotColors: Record<Tone, string> = {
  available: 'bg-available',
  warning: 'bg-warning',
  danger: 'bg-danger',
  muted: 'bg-ink-3',
  ink: 'bg-ink',
}

const textColors: Record<Tone, string> = {
  available: 'text-available',
  warning: 'text-warning',
  danger: 'text-danger',
  muted: 'text-ink-2',
  ink: 'text-ink',
}

export function StatusDot({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-2 text-sm font-medium ${textColors[tone]}`}>
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${dotColors[tone]}`} />
      {children}
    </span>
  )
}

export function EmptyState({
  children,
  icon: Icon = Inbox,
}: {
  children: ReactNode
  icon?: LucideIcon
}) {
  return (
    <div className="flex items-center gap-4 rounded-card border border-dashed border-line-strong bg-surface px-4 py-6 text-ink-2 sm:px-6">
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-full bg-paper-2 text-ink-2"
      >
        <Icon className="size-5" />
      </span>
      <p>{children}</p>
    </div>
  )
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-2xl bg-danger-tint p-4 text-danger">
      <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div className="flex flex-col items-start gap-1">{children}</div>
    </div>
  )
}

type LoadState = { data: unknown; error: unknown; refetch: () => unknown }

export function LoadError({ query }: { query: LoadState }) {
  const { t } = useTranslation()
  const failure = query.data === undefined ? query.error : null

  useEffect(() => {
    if (failure) toast.error(errorMessage(failure))
  }, [failure])

  if (!failure) return null
  return (
    <button
      type="button"
      onClick={() => void query.refetch()}
      className="min-h-11 self-start font-semibold underline underline-offset-3"
    >
      {t('common.retry')}
    </button>
  )
}
