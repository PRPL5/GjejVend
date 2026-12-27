import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Sheet } from '@/components/Sheet'
import { Button } from '@/components/ui'
import { useDeleteLot } from '../lotsApi'
import { Section } from './Section'

export function DeleteSection({ locationId }: { locationId: string }) {
  const { t } = useTranslation('listings')
  const navigate = useNavigate()
  const remove = useDeleteLot()
  const [asking, setAsking] = useState(false)

  function confirm() {
    remove.mutate(locationId)
    navigate('/owner/listings', { replace: true })
  }

  return (
    <Section title={t('delete.title')}>
      <p className="text-ink-2">{t('delete.text')}</p>
      <Button variant="secondary" className="self-start" onClick={() => setAsking(true)}>
        {t('delete.button')}
      </Button>
      <Sheet open={asking} title={t('delete.confirmTitle')} onClose={() => setAsking(false)}>
        <div className="flex flex-col gap-2">
          <Button variant="danger" onClick={confirm}>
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
