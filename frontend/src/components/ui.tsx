import { CircleCheck, LoaderCircle, TriangleAlert } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@/api/http'
import { ErrorBox } from './Feedback'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark'

const variants: Record<Variant, string> = {
  primary: 'bg-lime text-lime-ink hover:bg-lime-hover',
  secondary: 'border border-field-edge bg-surface text-ink hover:border-ink hover:bg-paper-2',
  ghost: 'text-ink hover:bg-paper-2',
  dark: 'bg-ink text-surface hover:bg-ink-2',
  danger: 'bg-danger text-white hover:bg-danger-hover',
}

export const buttonClass = (variant: Variant = 'primary', className = '') =>
  `inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 font-bold no-underline transition-[background-color,border-color,transform] duration-150 ease-(--ease-out) active:scale-[0.98] disabled:pointer-events-none disabled:not-aria-busy:border-transparent disabled:not-aria-busy:bg-paper-3 disabled:not-aria-busy:text-ink-3 ${variants[variant]} ${className}`

export function Button({
  variant = 'primary',
  loading = false,
  disabled,
  className = '',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      type="button"
      className={buttonClass(variant, className)}
      {...props}
      disabled={disabled || loading}
      aria-busy={loading}
    >
      {loading && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
      {children}
    </button>
  )
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-sh-2 sm:p-6">
      {title ? (
        <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">{title}</h2>
      ) : null}
      {children}
    </section>
  )
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="font-display text-4xl font-extrabold tracking-[-0.035em] sm:text-5xl">
          {title}
        </h1>
        {description ? <p className="max-w-[52ch] text-ink-2">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  )
}

export const pageClass = 'mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pt-10 pb-16 sm:px-6'

export function PageShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className={pageClass}>
      <PageHeader title={title} />
      {children}
    </main>
  )
}

export function Loading() {
  const { t } = useTranslation()
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">{t('common.loading')}</span>
      {[0, 1, 2].map((row) => (
        <div
          key={row}
          aria-hidden
          className="flex flex-col gap-2 border-b border-line py-4 last:border-0"
        >
          <span className="h-4 w-2/5 animate-skeleton rounded bg-paper-3" />
          <span className="h-3 w-3/5 animate-skeleton rounded bg-paper-2" />
        </div>
      ))}
    </div>
  )
}

export function errorText(error: unknown, t: (key: string) => string): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return t('common.errors.network')
    if (error.status === 401) return t('common.errors.unauthorized')
    if (error.status < 500 && error.message && !error.message.startsWith('HTTP '))
      return error.message
  }
  return t('common.errors.generic')
}

export function ErrorNotice({ error }: { error: unknown }) {
  const { t } = useTranslation()
  if (!error) return null
  return <ErrorBox>{errorText(error, t)}</ErrorBox>
}

const noticeTones = {
  success: { className: 'bg-success-tint text-available', Icon: CircleCheck },
  warning: { className: 'bg-warning-tint text-warning', Icon: TriangleAlert },
}

export function Notice({
  tone,
  children,
}: {
  tone: keyof typeof noticeTones
  children: ReactNode
}) {
  const { className, Icon } = noticeTones[tone]
  return (
    <p role="status" className={`flex items-start gap-3 rounded-2xl p-4 ${className}`}>
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0" />
      <span>{children}</span>
    </p>
  )
}

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="tabular font-display text-3xl font-extrabold tracking-[-0.03em]">{value}</dd>
      {hint ? <p className="text-sm text-ink-2">{hint}</p> : null}
    </div>
  )
}
