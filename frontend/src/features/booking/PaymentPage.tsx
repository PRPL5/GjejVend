import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { buttonClass, Card, PageShell } from '@/components/ui'
import { useOutcomeToast } from '@/components/useOutcomeToast'
import { PaymentStep } from './PaymentStep'

export function PaymentPage() {
  const { t } = useTranslation()
  const { bookingId = '' } = useParams()
  const [search] = useSearchParams()
  useOutcomeToast('payment', {
    cancelled: { tone: 'warning', message: t('payment.cancelled') },
  })

  return (
    <PageShell title={t('payment.title')}>
      {search.get('payment') === 'success' ? (
        <Card>
          <p className="font-semibold">{t('payment.success')}</p>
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
          <p className="text-ink-2">{t('bookings:checkout.paymentNote')}</p>
          <PaymentStep bookingId={bookingId} />
        </Card>
      )}
    </PageShell>
  )
}
