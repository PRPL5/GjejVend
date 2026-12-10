import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, ErrorNotice, Loading, PageShell } from '@/components/ui'
import { EmptyState } from '@/components/Feedback'
import { SelectField, TextField } from '@/components/Field'
import { AdminNav } from './AdminNav'
import { useAuditLogs } from './api'

const entityTypes = [
  'payments',
  'refunds',
  'provider_payouts',
  'bookings',
  'parking_locations',
  'parking_providers',
  'reviews',
  'reports',
  'verification_requests',
  'platform_settings',
  'user_roles',
]

/** Metadata arrives as JSON text; show it indented when it parses, as-is when it does not. */
export function prettyMetadata(metadata: string | null | undefined): string {
  if (!metadata) return ''
  try {
    return JSON.stringify(JSON.parse(metadata), null, 2)
  } catch {
    return metadata
  }
}

function startOfDay(value: string): string | undefined {
  return value ? new Date(`${value}T00:00:00`).toISOString() : undefined
}

function dayAfter(value: string): string | undefined {
  if (!value) return undefined
  const date = new Date(`${value}T00:00:00`)
  date.setDate(date.getDate() + 1)
  return date.toISOString()
}

export function AuditLogPage() {
  const { t } = useTranslation()
  const [entityType, setEntityType] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [actor, setActor] = useState('')
  const [openRow, setOpenRow] = useState<string | null>(null)

  const logs = useAuditLogs({
    entityType: entityType || undefined,
    actorId: /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(actor) ? actor : undefined,
    from: startOfDay(from),
    to: dayAfter(to),
    page,
  })
  const total = logs.data?.total ?? 0
  const pageSize = logs.data?.pageSize ?? 25
  const lastPage = Math.max(1, Math.ceil(total / pageSize))

  function changeFilter(apply: () => void) {
    apply()
    setPage(1)
    setOpenRow(null)
  }

  return (
    <PageShell title={t('admin.audit.title')}>
      <AdminNav />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label={t('admin.audit.entity')}
          value={entityType}
          onChange={(event) => changeFilter(() => setEntityType(event.target.value))}
        >
          <option value="">{t('admin.allStatuses')}</option>
          {entityTypes.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </SelectField>
        <TextField
          label={t('admin.audit.actorFilter')}
          value={actor}
          onChange={(event) => changeFilter(() => setActor(event.target.value.trim()))}
        />
        <TextField
          label={t('admin.from')}
          type="date"
          value={from}
          onChange={(event) => changeFilter(() => setFrom(event.target.value))}
        />
        <TextField
          label={t('admin.to')}
          type="date"
          value={to}
          onChange={(event) => changeFilter(() => setTo(event.target.value))}
        />
      </div>

      {logs.isPending ? <Loading /> : null}
      <ErrorNotice error={logs.error} />
      {logs.data?.items?.length === 0 ? <EmptyState>{t('admin.audit.empty')}</EmptyState> : null}

      {logs.data?.items?.length ? (
        <ul className="rounded-card bg-surface px-5 shadow-sh-1 sm:px-6">
          {logs.data.items.map((entry) => {
            const open = openRow === entry.id
            return (
              <li key={entry.id} className="border-b border-line last:border-0">
                <button
                  type="button"
                  className="group flex w-full items-start gap-3 py-4 text-left"
                  aria-expanded={open}
                  onClick={() => setOpenRow(open ? null : (entry.id ?? null))}
                >
                  <ChevronRight
                    aria-hidden
                    className={`mt-0.5 size-5 shrink-0 text-ink-2 transition-transform duration-200 ease-(--ease-out) ${open ? 'rotate-90' : ''}`}
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <span className="font-semibold group-hover:underline">
                        {entry.action} ·{' '}
                        <span className="font-mono text-sm font-medium">{entry.entityType}</span>
                      </span>
                      <span className="tabular text-sm text-ink-2">
                        {entry.createdAt ? new Date(entry.createdAt).toLocaleString('sq') : ''}
                      </span>
                    </span>
                    <span className="text-sm text-ink-2">
                      {t('admin.audit.actor')}:{' '}
                      <span className="font-mono">{entry.actorId ?? t('admin.audit.system')}</span>
                    </span>
                  </span>
                </button>
                {open ? (
                  <pre className="mb-4 ml-8 max-h-72 overflow-auto rounded-2xl bg-paper-2 p-4 font-mono text-xs leading-relaxed">
                    {prettyMetadata(entry.metadata)}
                  </pre>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}

      <div className="flex items-center justify-between gap-4">
        <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          <ChevronLeft aria-hidden className="size-4" />
          {t('admin.audit.previous')}
        </Button>
        <span className="tabular text-sm text-ink-2">
          {t('admin.audit.page', { page, pages: lastPage })}
        </span>
        <Button variant="secondary" disabled={page >= lastPage} onClick={() => setPage(page + 1)}>
          {t('admin.audit.next')}
          <ChevronRight aria-hidden className="size-4" />
        </Button>
      </div>
    </PageShell>
  )
}
