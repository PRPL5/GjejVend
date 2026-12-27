import { Bell, CheckCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button, Loading, MoreButton, PageHeader } from '@/components/ui'
import { EmptyState, LoadError } from '@/components/Feedback'
import {
  useMarkNotificationsRead,
  useNotifications,
  useUnreadCount,
} from '@/features/booking/bookingsApi'
import { useFormat } from '@/features/booking/format'

export function NotificationsPage() {
  const { t, i18n } = useTranslation('bookings')
  const format = useFormat()
  const notifications = useNotifications()
  const unread = useUnreadCount()
  const markRead = useMarkNotificationsRead()

  if (notifications.isPending) return <Loading />
  if (!notifications.data) return <LoadError query={notifications} />

  const { items } = notifications.data

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('notifications.title')}
        actions={
          unread > 0 && (
            <Button variant="secondary" type="button" onClick={() => markRead.mutate(null)}>
              <CheckCheck aria-hidden className="size-4" />
              {t('notifications.markAllRead')}
            </Button>
          )
        }
      />
      {items.length === 0 ? (
        <EmptyState icon={Bell}>{t('notifications.empty')}</EmptyState>
      ) : (
        <ul className="rounded-card bg-surface px-5 shadow-sh-1 sm:px-6">
          {items.map((n) => (
            <li
              key={n.id}
              className="flex flex-wrap items-start justify-between gap-4 border-b border-line py-4 last:border-0"
            >
              <div className="relative flex min-w-0 flex-1 flex-col gap-1 pl-5">
                {!n.readAt && (
                  <span aria-hidden className="absolute top-2 left-0 size-2 rounded-full bg-ink" />
                )}
                <span className={n.readAt ? 'text-ink-2' : 'font-semibold'}>
                  {i18n.exists(`bookings:notifications.types.${n.type}`)
                    ? t(`notifications.types.${n.type}`)
                    : n.title}
                </span>
                <span className="text-sm text-ink-2">
                  {n.body} · {format.dateTime(n.createdAt)}
                </span>
                {(n.type === 'review_reminder' || n.type === 'booking_reminder') && n.entityId && (
                  <Link to={`/bookings/${n.entityId}`}>{t('notifications.openTicket')}</Link>
                )}
              </div>
              {!n.readAt && (
                <Button
                  variant="ghost"
                  className="text-sm"
                  type="button"
                  onClick={() => markRead.mutate(n.id)}
                >
                  {t('notifications.markRead')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <MoreButton list={notifications} />
    </div>
  )
}

export function NotificationBadge() {
  const { t } = useTranslation('bookings')
  const unread = useUnreadCount()
  if (unread === 0) return null
  return (
    <span className="tabular ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1.5 text-xs font-semibold text-paper">
      <span aria-hidden>{unread}</span>
      <span className="sr-only">{t('notifications.unread', { count: unread })}</span>
    </span>
  )
}
