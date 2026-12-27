import { Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@/api/http'
import { TextField } from '@/components/Field'
import { EmptyState, ErrorMessage, StatusDot } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Button, Card, Loading, PageShell } from '@/components/ui'
import { AdminNav } from './AdminNav'
import {
  MANAGED_ROLES,
  useAdminUsers,
  useChangeUser,
  useMe,
  type AdminUser,
  type Role,
} from './usersApi'

function displayName(user: AdminUser) {
  return [user.firstName, user.lastName].filter(Boolean).join(' ')
}

function UserRow({ user, me }: { user: AdminUser; me: string | undefined }) {
  const { t } = useTranslation()
  const change = useChangeUser()
  const [asking, setAsking] = useState<'suspend' | 'removeOwner' | null>(null)
  const roles = user.roles ?? []
  const name = displayName(user)
  const suspended = user.status === 'Suspended'
  const suspendLabel = t(suspended ? 'admin.users.reactivate' : 'admin.users.suspend')
  const error =
    change.error instanceof ApiError && change.error.code
      ? t(`admin.users.errors.${change.error.code}`)
      : null

  function confirm() {
    change.mutate(
      asking === 'suspend'
        ? { userId: user.id!, suspend: true }
        : { userId: user.id!, role: 'Provider', grant: false },
    )
    setAsking(null)
  }

  return (
    <li className="flex flex-col gap-3 border-b border-field-edge py-4 last:border-b-0">
      <div className="flex flex-col">
        <span className="font-bold">{name || user.email}</span>
        {name ? <span className="text-sm text-ink-2">{user.email}</span> : null}
        <span className="text-sm text-ink-2">
          {roles.map((role) => t(`admin.users.roles.${role}`)).join(' · ')}
        </span>
        {suspended ? <StatusDot tone="danger">{t('admin.users.suspended')}</StatusDot> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {MANAGED_ROLES.map((role: Role) => {
          const has = roles.includes(role)
          const self = role === 'Admin' && has && user.id === me
          const label = t(has ? `admin.users.remove.${role}` : `admin.users.grant.${role}`)
          return (
            <Button
              key={role}
              type="button"
              variant={has ? 'secondary' : 'dark'}
              disabled={self || change.isPending}
              onClick={() =>
                role === 'Provider' && has
                  ? setAsking('removeOwner')
                  : change.mutate({ userId: user.id!, role, grant: !has })
              }
              aria-label={`${label}: ${name || user.email}`}
            >
              {label}
            </Button>
          )
        })}
        <Button
          type="button"
          variant="secondary"
          disabled={user.id === me || change.isPending}
          onClick={() =>
            suspended ? change.mutate({ userId: user.id!, suspend: false }) : setAsking('suspend')
          }
          aria-label={`${suspendLabel}: ${name || user.email}`}
        >
          {suspendLabel}
        </Button>
      </div>
      <Sheet
        open={asking !== null}
        title={`${t(asking === 'suspend' ? 'admin.users.suspend' : 'admin.users.remove.Provider')}: ${name || user.email}`}
        onClose={() => setAsking(null)}
      >
        <p className="text-ink-2">{t(`admin.users.confirm.${asking ?? 'suspend'}.text`)}</p>
        <div className="flex flex-col gap-2">
          <Button type="button" variant="danger" onClick={confirm}>
            {t(`admin.users.confirm.${asking ?? 'suspend'}.submit`)}
          </Button>
          <Button type="button" variant="secondary" onClick={() => setAsking(null)}>
            {t('admin.users.confirm.keep')}
          </Button>
        </div>
      </Sheet>
      {change.isError ? (
        error ? (
          <p className="text-sm text-danger">{error}</p>
        ) : (
          <ErrorMessage error={change.error} />
        )
      ) : null}
    </li>
  )
}

export function AdminUsersPage() {
  const { t } = useTranslation()
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')
  const users = useAdminUsers(query)
  const me = useMe().data?.id

  function submit(event: FormEvent) {
    event.preventDefault()
    setQuery(draft.trim())
  }

  return (
    <PageShell title={t('admin.users.title')}>
      <AdminNav />
      <form onSubmit={submit} className="flex items-end gap-2">
        <TextField
          label={t('admin.users.search')}
          type="search"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t('admin.users.searchHint')}
          className="flex-1"
        />
        <Button type="submit" variant="secondary" aria-label={t('admin.users.search')}>
          <Search aria-hidden size={18} />
        </Button>
      </form>
      {users.isPending ? <Loading /> : null}
      {users.isError ? (
        <ErrorMessage error={users.error} onRetry={() => void users.refetch()} />
      ) : null}
      {users.isSuccess && users.data.length === 0 ? (
        <EmptyState>{t('admin.users.empty')}</EmptyState>
      ) : null}
      {users.isSuccess && users.data.length > 0 ? (
        <Card title={t('admin.users.count', { count: users.data.length })}>
          <ul className="flex flex-col">
            {users.data.map((user) => (
              <UserRow key={user.id} user={user} me={me} />
            ))}
          </ul>
        </Card>
      ) : null}
    </PageShell>
  )
}
