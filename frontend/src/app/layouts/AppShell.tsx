import { Bell, LogOut, Menu, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Logo } from '@/components/Logo'
import { OfflineBanner } from '@/components/OfflineBanner'
import { buttonClass } from '@/components/ui'
import { signOut, useSession } from '@/features/auth/session'
import { useIsAdmin } from '@/features/admin/usersApi'
import { NotificationBadge } from '@/features/booking/NotificationsPage'
import { useProfileLanguage } from '@/features/profile/profileApi'

const barLink = ({ isActive }: { isActive: boolean }) =>
  `inline-flex h-10 items-center gap-1 rounded-full px-4 font-semibold no-underline transition-colors ${
    isActive ? 'bg-paper-2 text-ink' : 'text-ink-2 hover:bg-paper-2 hover:text-ink'
  }`

const menuLink = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-11 items-center gap-1 rounded-full px-3 no-underline transition-colors ${
    isActive ? 'bg-paper-2 font-semibold text-ink' : 'text-ink hover:bg-paper-2'
  }`

type Item = { to: string; label: string; end?: boolean; badge?: boolean }

function useMenu() {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const { pathname } = useLocation()
  const [lastPath, setLastPath] = useState(pathname)
  if (pathname !== lastPath) {
    setLastPath(pathname)
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      toggle.current?.focus()
    }
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  return { open, setOpen, root, toggle }
}

export function AppShell() {
  const { t } = useTranslation()
  const session = useSession((state) => state.session)
  const { open, setOpen, root, toggle } = useMenu()
  const panelId = useId()
  useProfileLanguage()
  const isAdmin = useIsAdmin()

  const driver: Item[] = [
    { to: '/map', label: t('nav.map') },
    { to: '/bookings', label: t('bookings:nav.bookings'), end: true },
    { to: '/favorites', label: t('bookings:nav.favorites') },
    { to: '/notifications', label: t('bookings:nav.notifications'), badge: true },
  ]
  const groups: { title: string; items: Item[] }[] = [
    {
      title: t('nav.groups.owner'),
      items: [
        { to: '/owners', label: t('nav.forOwners') },
        { to: '/owner', label: t('nav.owner'), end: true },
        { to: '/owner/listings', label: t('listings:nav.myLots') },
        { to: '/owner/arrivals', label: t('bookings:nav.arrivals') },
        { to: '/owner/reviews', label: t('bookings:nav.ownerReviews') },
      ],
    },
    {
      title: t('nav.groups.account'),
      items: [
        { to: '/me/profile', label: t('profile:nav.profile') },
        { to: '/me/invoices', label: t('nav.invoices') },
        ...(isAdmin ? [{ to: '/admin', label: t('nav.admin') }] : []),
      ],
    },
  ]

  return (
    <>
      <header className="sticky top-0 z-30 bg-linear-to-b from-paper from-55% to-transparent px-3 pt-3 sm:px-4">
        <div
          ref={root}
          className="relative mx-auto flex h-15 max-w-5xl items-center gap-2 rounded-full bg-surface pr-2 pl-4 shadow-sh-1 sm:pl-5"
        >
          <div className="mr-auto min-w-0 sm:mr-4">
            <Logo />
          </div>

          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {driver.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={barLink}>
                {item.label}
                {item.badge && session && <NotificationBadge />}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1">
            {session && (
              <NavLink
                to="/notifications"
                aria-label={t('bookings:nav.notifications')}
                className="relative grid size-11 place-items-center rounded-full text-ink-2 no-underline hover:bg-paper-2 hover:text-ink md:hidden"
              >
                <Bell aria-hidden className="size-5" />
                <span className="absolute -top-0.5 -right-1">
                  <NotificationBadge />
                </span>
              </NavLink>
            )}
            {!session && (
              <Link to="/sign-in" className={buttonClass('primary', 'min-h-11')}>
                {t('nav.signIn')}
              </Link>
            )}
            <button
              ref={toggle}
              type="button"
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => setOpen(!open)}
              className="inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-full font-semibold text-ink hover:bg-paper-2 sm:px-4"
            >
              {open ? (
                <X aria-hidden className="size-5" />
              ) : (
                <Menu aria-hidden className="size-5" />
              )}
              <span className="sr-only sm:not-sr-only">{t('nav.menu')}</span>
            </button>
          </div>

          {open && (
            <div
              id={panelId}
              className="absolute inset-x-0 top-[calc(100%+0.5rem)] flex flex-col gap-4 rounded-card bg-surface p-3 shadow-sh-2 sm:right-0 sm:left-auto sm:w-80"
            >
              <nav aria-label={t('nav.menu')} className="flex flex-col gap-4">
                <MenuGroup title={t('nav.groups.drive')} items={driver} className="md:hidden" />
                {groups.map((group) => (
                  <MenuGroup key={group.title} title={group.title} items={group.items} />
                ))}
              </nav>
              {session && (
                <div className="flex items-center justify-between gap-2 border-t border-line pt-3 pl-3">
                  <span className="truncate text-sm text-ink-2">{session.email}</span>
                  <button
                    type="button"
                    onClick={signOut}
                    className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3 font-semibold hover:bg-paper-2"
                  >
                    <LogOut aria-hidden className="size-4" />
                    {t('nav.signOut')}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>
      <OfflineBanner />
      <Outlet />
    </>
  )
}

function MenuGroup({
  title,
  items,
  className = '',
}: {
  title: string
  items: Item[]
  className?: string
}) {
  const session = useSession((state) => state.session)
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <p className="px-3 text-sm text-ink-2">{title}</p>
      <ul className="flex flex-col">
        {items.map((item) => (
          <li key={item.to}>
            <NavLink to={item.to} end={item.end} className={menuLink}>
              {item.label}
              {item.badge && session && <NotificationBadge />}
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  )
}
