import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { buttonClass, PageShell } from '@/components/ui'

function FallbackPage({ kind }: { kind: 'notFound' | 'crash' }) {
  const { t } = useTranslation()
  return (
    <PageShell title={t(`fallback.${kind}.title`)}>
      <p className="max-w-[52ch] text-lg text-ink-2">{t(`fallback.${kind}.text`)}</p>
      <div className="flex flex-wrap gap-3">
        <Link to="/map" reloadDocument={kind === 'crash'} className={buttonClass('primary')}>
          {t('nav.map')}
        </Link>
        <Link to="/" reloadDocument={kind === 'crash'} className={buttonClass('secondary')}>
          {t('fallback.home')}
        </Link>
      </div>
    </PageShell>
  )
}

export const NotFoundPage = () => <FallbackPage kind="notFound" />

export const CrashPage = () => <FallbackPage kind="crash" />
