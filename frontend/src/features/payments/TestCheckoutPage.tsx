import { CreditCard } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { LoadError } from '@/components/Feedback'
import { Button, buttonClass, Card, Loading, PageShell } from '@/components/ui'
import { formatMoney } from '@/lib/format'
import { usePayTestCheckout, useTestCheckout } from './testCheckoutApi'

export function TestCheckoutPage() {
  const { t, i18n } = useTranslation()
  const { reference = '' } = useParams()
  const navigate = useNavigate()
  const checkout = useTestCheckout(reference)
  const pay = usePayTestCheckout(reference)

  if (checkout.isPending) return <Loading />
  if (!checkout.data) return <LoadError query={checkout} />

  const details = checkout.data
  const returnPath = details.returnPath ?? '/bookings'
  const amount = formatMoney(details.amount, details.currency, i18n.language)

  function confirm() {
    pay.mutate(undefined, { onSuccess: () => navigate(`${returnPath}?payment=success`) })
  }

  return (
    <PageShell title={t('testCheckout.title')}>
      <Card>
        <p className="text-ink-2">{t('testCheckout.note')}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
          <dt className="text-ink-2">{t('testCheckout.booking')}</dt>
          <dd className="font-mono font-semibold">{details.bookingReference}</dd>
          <dt className="text-ink-2">{t('testCheckout.amount')}</dt>
          <dd className="font-display text-2xl font-extrabold">{amount}</dd>
        </dl>
        {details.status === 'Succeeded' ? (
          <>
            <p className="font-semibold">{t('payment.success')}</p>
            <Link
              className={buttonClass('secondary', 'self-start')}
              to={returnPath.replace(/\/pay$/, '')}
            >
              {t('testCheckout.openTicket')}
            </Link>
          </>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button onClick={confirm} loading={pay.isPending}>
              <CreditCard aria-hidden className="size-4" />
              {t('testCheckout.pay', { amount })}
            </Button>
            <Link className={buttonClass('secondary')} to={`${returnPath}?payment=cancelled`}>
              {t('testCheckout.cancel')}
            </Link>
          </div>
        )}
      </Card>
    </PageShell>
  )
}
