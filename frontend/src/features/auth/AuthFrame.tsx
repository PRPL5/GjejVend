import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { LanguageChoice } from '@/components/LanguageChoice'
import { Logo } from '@/components/Logo'
import { PageHeader } from '@/components/ui'

export function AuthFrame({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <main className="flex min-h-dvh flex-col gap-10 px-4 pt-3 pb-10 sm:px-8">
        <Logo />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8">
          <PageHeader title={title} />
          {children}
          <LanguageChoice />
        </div>
      </main>
      <aside className="sticky top-4 m-4 hidden h-[calc(100dvh-2rem)] flex-col justify-between rounded-card bg-ink p-12 lg:flex">
        <Logo inverted />
        <p className="max-w-[12ch] font-display text-7xl leading-[0.98] font-extrabold tracking-[-0.045em] text-balance text-surface">
          {t('auth.sideLine')}{' '}
          <span className="box-decoration-clone rounded-[0.18em] bg-lime px-[0.12em] text-lime-ink">
            {t('auth.sideMark')}
          </span>
        </p>
      </aside>
    </div>
  )
}

export function AuthSwitch({
  question,
  action,
  to,
}: {
  question: string
  action: string
  to: string
}) {
  const { state } = useLocation()
  return (
    <p className="text-center text-sm text-ink-2">
      {question}{' '}
      <Link
        to={to}
        state={state}
        className="inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4"
      >
        {action}
      </Link>
    </p>
  )
}
