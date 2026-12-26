import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { ErrorMessage } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Button } from '@/components/ui'
import { useDeleteLot } from '../lotsApi'
import { Section } from './Section'

export function DeleteSection({ locationId }: { locationId: string }) {
  const { t } = useTranslation('listings')
  const navigate = useNavigate()
  const remove = useDeleteLot(locationId)
  const [asking, setAsking] = useState(false)

  return (
    <Section title={t('delete.title')}>
      <p className="text-ink-2">{t('delete.text')}</p>
      <Button variant="secondary" className="self-start" onClick={() => setAsking(true)}>
        {t('delete.button')}
      </Button>
      <Sheet open={asking} title={t('delete.confirmTitle')} onClose={() => setAsking(false)}>
        {remove.isError ? <ErrorMessage error={remove.error} /> : null}
        <div className="flex flex-col gap-2">
          <Button
            variant="danger"
            loading={remove.isPending}
            onClick={() =>
              remove.mutate(undefined, {
                onSuccess: () => navigate('/owner/listings', { replace: true }),
              })
            }
          >
            {t('delete.confirm')}
          </Button>
          <Button variant="secondary" onClick={() => setAsking(false)}>
            {t('delete.keep')}
          </Button>
        </div>
      </Sheet>
    </Section>
  )
}
