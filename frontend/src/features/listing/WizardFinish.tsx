import { CircleCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button, buttonClass, PageHeader } from '@/components/ui'
import { FeaturesSection } from './edit/FeaturesSection'
import { PhotosSection } from './edit/PhotosSection'
import { SubmitSection } from './edit/SubmitSection'

export const WIZARD_STEPS = 5

/** The progress bar and title of one wizard step ("Step 2 of 5"). */
export function WizardStep({ step, title, sub }: { step: number; title: string; sub: string }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-semibold text-ink-3">
        {t('listing.step', { n: step, total: WIZARD_STEPS })}
      </p>
      <div className="flex gap-1" aria-hidden>
        {Array.from({ length: WIZARD_STEPS }, (_, i) => i + 1).map((n) => (
          <span
            key={n}
            className={`h-1.5 flex-1 rounded-full ${n <= step ? 'bg-ink' : 'bg-paper-3'}`}
          />
        ))}
      </div>
      <PageHeader title={title} description={sub} />
    </div>
  )
}

/**
 * The last wizard steps (M1), once the draft lot exists: 4 amenities, vehicle types and photos;
 * 5 documents and submit for review. Each part is saved as the owner goes, so leaving here keeps a
 * draft the owner finishes later from "My lots".
 */
export function WizardFinish({ locationId }: { locationId: string }) {
  const { t } = useTranslation()
  const { t: tl } = useTranslation('listings')
  const [step, setStep] = useState<4 | 5 | 'sent'>(4)
  const later = `/owner/listings/${locationId}`

  if (step === 'sent') {
    return (
      <section className="flex flex-col items-start gap-4 rounded-card bg-surface p-6 shadow-sh-2 sm:p-8">
        <CircleCheck aria-hidden className="size-10 text-available" />
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em]">
          {tl('wizard.sentTitle')}
        </h1>
        <p className="max-w-[52ch] text-ink-3">{tl('wizard.sentText')}</p>
        <Link to={later} className={buttonClass('primary')}>
          {tl('wizard.openLot')}
        </Link>
      </section>
    )
  }

  return (
    <div className="flex flex-col gap-8">
      {step === 4 ? (
        <>
          <WizardStep step={4} title={tl('wizard.s4Title')} sub={tl('wizard.s4Sub')} />
          <FeaturesSection locationId={locationId} />
          <PhotosSection locationId={locationId} />
          <div className="flex justify-end">
            <Button onClick={() => setStep(5)}>{t('listing.next')}</Button>
          </div>
        </>
      ) : (
        <>
          <WizardStep step={5} title={tl('wizard.s5Title')} sub={tl('wizard.s5Sub')} />
          <SubmitSection locationId={locationId} onSubmitted={() => setStep('sent')} />
          <div className="flex flex-wrap justify-between gap-3">
            <Button variant="secondary" onClick={() => setStep(4)}>
              {t('listing.back')}
            </Button>
            <Link to={later} className={buttonClass('ghost')}>
              {tl('wizard.later')}
            </Link>
          </div>
        </>
      )}
    </div>
  )
}
