import type { LucideIcon } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'

export type WorkspaceLink = {
  to: string
  label: string
  Icon: LucideIcon
  end?: boolean
  count?: number
}

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `group flex min-h-11 shrink-0 items-center gap-3 rounded-full px-4 font-semibold whitespace-nowrap no-underline transition-colors ${
    isActive ? 'bg-ink text-surface' : 'text-ink-2 hover:bg-paper-2 hover:text-ink'
  }`

export function Workspace({
  label,
  links,
  children,
}: {
  label: string
  links: WorkspaceLink[]
  children: ReactNode
}) {
  const nav = useRef<HTMLElement>(null)
  const { pathname } = useLocation()

  useEffect(() => {
    nav.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [pathname])

  return (
    <div className="mx-auto grid w-full max-w-7xl grid-cols-[minmax(0,1fr)] gap-6 px-4 pt-6 pb-16 sm:px-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-8 lg:pt-8">
      <nav
        ref={nav}
        aria-label={label}
        className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:sticky lg:top-24 lg:mx-0 lg:flex-col lg:self-start lg:rounded-card lg:bg-surface lg:p-3 lg:shadow-sh-1"
      >
        {links.map(({ to, label: name, Icon, end, count }) => (
          <NavLink key={to} to={to} end={end} className={linkClass}>
            <Icon aria-hidden className="size-5 shrink-0" />
            {name}
            {count ? (
              <span className="tabular ml-auto grid h-6 min-w-6 place-items-center rounded-full bg-lime px-1.5 text-xs font-bold text-lime-ink">
                {count}
              </span>
            ) : null}
          </NavLink>
        ))}
      </nav>
      <main className="flex w-full max-w-4xl min-w-0 flex-col gap-8 has-data-wide:max-w-none">
        {children}
      </main>
    </div>
  )
}
