import { CircleDollarSign, MapPinned, Minus, Plus, ReceiptText, Smartphone } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { api, unwrap } from '@/api/http'
import { buttonClass } from '@/components/ui'
import { useFormat } from '@/features/booking/format'

const DAYS = 30

function Stepper({
  label,
  value,
  step,
  min,
  display,
  onChange,
}: {
  label: string
  value: number
  step: number
  min: number
  display: string
  onChange: (value: number) => void
}) {
  const { t } = useTranslation()
  const round = (next: number) => Math.round(next * 100) / 100
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold text-ink-2">{label}</span>
      <div className="flex items-center justify-between rounded-control border border-field-edge bg-surface p-1">
        <button
          type="button"
          aria-label={`${t('ownersPage.less')}: ${label}`}
          disabled={value <= min}
          onClick={() => onChange(round(Math.max(min, value - step)))}
          className="grid size-11 place-items-center rounded-full hover:bg-paper-2 disabled:text-ink-3"
        >
          <Minus aria-hidden className="size-5" />
        </button>
        <output aria-live="polite" className="tabular text-lg font-bold">
          {display}
        </output>
        <button
          type="button"
          aria-label={`${t('ownersPage.more')}: ${label}`}
          onClick={() => onChange(round(value + step))}
          className="grid size-11 place-items-center rounded-full hover:bg-paper-2"
        >
          <Plus aria-hidden className="size-5" />
        </button>
      </div>
    </div>
  )
}

export function OwnersPage() {
  const { t } = useTranslation()
  const format = useFormat()
  const [spots, setSpots] = useState(10)
  const [hours, setHours] = useState(4)
  const [price, setPrice] = useState(0.8)
  const gross = spots * hours * price * DAYS
  const fee = useQuery({ queryKey: ['fees'], queryFn: () => unwrap(api.GET('/api/fees')) }).data
    ?.commissionRate

  const benefits = [
    { Icon: CircleDollarSign, title: t('ownersPage.b1'), text: t('ownersPage.b1Text') },
    { Icon: MapPinned, title: t('ownersPage.b2'), text: t('ownersPage.b2Text') },
    { Icon: Smartphone, title: t('ownersPage.b3'), text: t('ownersPage.b3Text') },
    { Icon: ReceiptText, title: t('ownersPage.b4'), text: t('ownersPage.b4Text') },
  ]
  const steps = [
    { title: t('ownersPage.s1'), text: t('ownersPage.s1Text') },
    { title: t('ownersPage.s2'), text: t('ownersPage.s2Text') },
    { title: t('ownersPage.s3'), text: t('ownersPage.s3Text') },
    { title: t('ownersPage.s4'), text: t('ownersPage.s4Text') },
  ]
  const heading =
    'font-display text-4xl font-extrabold tracking-[-0.035em] text-balance sm:text-5xl'

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-24 px-4 pt-12 pb-20 sm:px-6">
      <section className="flex flex-col items-center gap-6 text-center">
        <h1 className="max-w-[14ch] font-display text-[clamp(2.75rem,5vw+1rem,5.25rem)] leading-[1.04] font-extrabold tracking-[-0.045em] text-balance">
          {t('ownersPage.line')}{' '}
          <span className="box-decoration-clone rounded-[0.18em] bg-lime px-[0.12em] text-lime-ink">
            {t('ownersPage.mark')}
          </span>
        </h1>
        <p className="max-w-[52ch] text-lg text-ink-3 sm:text-xl">{t('ownersPage.sub')}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            to="/owner/listings/new"
            className={buttonClass('primary', 'min-h-14 px-8 text-lg')}
          >
            {t('ownersPage.list')}
          </Link>
          <a href="#calculator" className={buttonClass('secondary', 'min-h-14 px-8 text-lg')}>
            {t('ownersPage.calc')}
          </a>
        </div>
      </section>

      <section className="flex flex-col gap-8">
        <h2 className={heading}>{t('ownersPage.benefitsTitle')}</h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {benefits.map(({ Icon, title, text }) => (
            <li key={title} className="flex gap-4 rounded-card bg-surface p-6 shadow-sh-1">
              <span className="grid size-11 shrink-0 place-items-center rounded-control bg-lime text-lime-ink">
                <Icon aria-hidden className="size-5" />
              </span>
              <span className="flex flex-col gap-1">
                <span className="font-display text-xl font-extrabold tracking-[-0.02em]">
                  {title}
                </span>
                <span className="text-ink-3">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section id="calculator" className="grid scroll-mt-24 items-center gap-10 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 className={heading}>{t('ownersPage.calcTitle')}</h2>
            <p className="text-lg text-ink-3">{t('ownersPage.calcSub')}</p>
          </div>
          <Stepper
            label={t('ownersPage.spots')}
            value={spots}
            step={1}
            min={1}
            display={String(spots)}
            onChange={setSpots}
          />
          <Stepper
            label={t('ownersPage.hoursPerDay')}
            value={hours}
            step={1}
            min={1}
            display={String(hours)}
            onChange={setHours}
          />
          <Stepper
            label={t('ownersPage.price')}
            value={price}
            step={0.1}
            min={0.1}
            display={format.money(price, 'EUR')}
            onChange={setPrice}
          />
        </div>
        <div className="flex flex-col gap-4 rounded-card bg-ink p-8 text-surface">
          <p className="text-ink-muted">{t('ownersPage.gross')}</p>
          <p
            aria-live="polite"
            className="tabular font-display text-6xl font-extrabold tracking-[-0.045em] text-lime"
          >
            {format.money(gross, 'EUR')}
          </p>
          <p className="text-sm text-ink-muted">{t('ownersPage.grossNote')}</p>
          {fee != null ? (
            <p className="text-sm text-ink-muted">
              {t('ownersPage.fee', { percent: Math.round(fee * 1000) / 10 })}
            </p>
          ) : null}
        </div>
      </section>

      <section className="flex flex-col gap-8">
        <h2 className={heading}>{t('ownersPage.stepsTitle')}</h2>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => (
            <li
              key={step.title}
              className="flex flex-col gap-2 rounded-card bg-surface p-6 shadow-sh-1"
            >
              <span className="mb-2 grid size-11 place-items-center rounded-full bg-lime text-lg font-extrabold text-lime-ink">
                {index + 1}
              </span>
              <span className="font-display text-xl font-extrabold tracking-[-0.02em]">
                {step.title}
              </span>
              <span className="text-ink-3">{step.text}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-3 rounded-card bg-surface p-6 shadow-sh-1 sm:p-10">
        <h2 className={heading}>{t('ownersPage.visitTitle')}</h2>
        <p className="max-w-[60ch] text-lg text-ink-2">{t('ownersPage.visitText')}</p>
      </section>

      <section className="flex flex-col items-center gap-6 rounded-card bg-ink px-6 py-14 text-center">
        <h2 className="max-w-[18ch] font-display text-4xl font-extrabold tracking-[-0.035em] text-balance text-surface sm:text-5xl">
          {t('ownersPage.closing')}
        </h2>
        <Link to="/owner/listings/new" className={buttonClass('primary', 'min-h-14 px-8 text-lg')}>
          {t('ownersPage.list')}
        </Link>
      </section>
    </main>
  )
}
