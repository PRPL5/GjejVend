import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { buttonClass, Card, Notice, PageShell } from '@/components/ui'
import { PaymentStep } from './PaymentStep'

export function PaymentPage() {
  const { t } = useTranslation()
  const { bookingId = '' } = useParams()
  const [search] = useSearchParams()
  const outcome = search.get('payment')

  return (
    <PageShell title={t('payment.title')}>
      {outcome === 'success' ? (
        <Card>
          <Notice tone="success">{t('payment.success')}</Notice>
          <p className="text-ink-2">{t('payment.successHint')}</p>
          <div className="flex flex-wrap gap-3">
            <Link className={buttonClass('primary')} to={`/bookings/${bookingId}`}>
              {t('testCheckout.openTicket')}
              <ArrowRight aria-hidden className="size-4" />
            </Link>
            <Link className={buttonClass('secondary')} to="/me/invoices">
              {t('payment.viewInvoices')}
            </Link>
          </div>
        </Card>
      ) : (
        <Card>
          {outcome === 'cancelled' ? (
            <Notice tone="warning">{t('payment.cancelled')}</Notice>
          ) : null}
          <Notice tone="warning">{t('bookings:checkout.paymentNote')}</Notice>
          <PaymentStep bookingId={bookingId} />
        </Card>
      )}
    </PageShell>
  )
}
