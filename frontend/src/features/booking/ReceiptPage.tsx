import { Printer } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { api, unwrap } from '@/api/http'
import { LoadError } from '@/components/Feedback'
import { Button, Card, Loading, PageShell } from '@/components/ui'
import { useFormat } from '@/features/booking/format'

export function ReceiptPage() {
  const { t } = useTranslation()
  const format = useFormat()
  const { bookingId = '' } = useParams()
  const receipt = useQuery({
    queryKey: ['payments', 'receipt', bookingId],
    queryFn: () =>
      unwrap(
        api.GET('/api/payments/bookings/{bookingId}/receipt', { params: { path: { bookingId } } }),
      ),
    retry: false,
  })
  const data = receipt.data
  const money = (value: number) => format.money(value, data?.currency ?? 'EUR')

  return (
    <PageShell title={t('receipt.title')}>
      {receipt.isPending ? <Loading /> : null}
      <LoadError query={receipt} />
      {data ? (
        <Card>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
            <dt>{t('receipt.reference')}</dt>
            <dd>{data.reference}</dd>
            <dt>{t('receipt.lot')}</dt>
            <dd>
              {data.lotName}, {data.address}
            </dd>
            <dt>{t('receipt.period')}</dt>
            <dd>
              {format.dateTime(data.startsAt ?? '')} – {format.dateTime(data.endsAt ?? '')}
            </dd>
            <dt>{t('receipt.plate')}</dt>
            <dd>{data.vehiclePlate}</dd>
            <dt>{t('receipt.total')}</dt>
            <dd className="font-semibold">{money(data.total ?? 0)}</dd>
            {data.commission != null ? (
              <>
                <dt>{t('receipt.commission')}</dt>
                <dd>{money(data.commission)}</dd>
              </>
            ) : null}
          </dl>
          <Button
            variant="secondary"
            className="self-start print:hidden"
            onClick={() => window.print()}
          >
            <Printer aria-hidden className="size-4" />
            {t('receipt.print')}
          </Button>
        </Card>
      ) : null}
    </PageShell>
  )
}
