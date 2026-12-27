import {
  ArrowRight,
  Check,
  ChevronDown,
  Clock3,
  CreditCard,
  ReceiptText,
  ShieldCheck,
} from 'lucide-react'
import { useLayoutEffect, useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { EmptyState } from '@/components/Feedback'
import { Logo } from '@/components/Logo'
import { buttonClass } from '@/components/ui'
import { fromLocalInput, toLocalInput } from '@/features/booking/format'
import { HealthBadge } from '@/features/health/HealthBadge'
import { freeSpots, neighbourhoods, useCitySearch, type SearchHit } from '@/features/search/api'
import { lotPath, useLotLabels } from '@/features/search/labels'
import { LotMap } from '@/features/search/LotMap'

const DURATIONS = [1, 2, 3, 4, 6, 8]

function nextQuarterHour(): Date {
  const start = new Date(Date.now() + 15 * 60_000)
  start.setMinutes(Math.ceil(start.getMinutes() / 15) * 15, 0, 0)
  return start
}

function useContentBottom() {
  const [element, setElement] = useState<HTMLDivElement | null>(null)
  const [bottom, setBottom] = useState(0)
  useLayoutEffect(() => {
    if (!element) return
    const measure = () => setBottom(element.offsetTop + element.offsetHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])
  return [setElement, bottom] as const
}

function FindForm({ hoods }: { hoods: string[] }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [hood, setHood] = useState('')
  const [start, setStart] = useState(() => toLocalInput(nextQuarterHour()))
  const [hours, setHours] = useState(2)

  function submit(event: FormEvent) {
    event.preventDefault()
    const from = new Date(fromLocalInput(start))
    const to = new Date(from.getTime() + hours * 3_600_000)
    const params = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() })
    if (hood) params.set('hood', hood)
    navigate(`/map?${params}`)
  }

  const field =
    'flex min-h-15 min-w-0 flex-col justify-center gap-0.5 rounded-[1.25rem] px-4 text-left transition-colors hover:bg-paper-2 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ink'
  const label = 'text-xs font-semibold text-ink-3'
  const control = 'w-full min-w-0 bg-transparent font-bold text-ink outline-none'

  return (
    <form
      onSubmit={submit}
      className="grid w-full max-w-215 gap-1 rounded-card bg-surface p-2 shadow-sh-2 md:grid-cols-[1.5fr_1fr_0.8fr_auto] md:rounded-[1.75rem]"
    >
      <label className={field}>
        <span className={label}>{t('discover.find.where')}</span>
        <select className={control} value={hood} onChange={(e) => setHood(e.target.value)}>
          <option value="">{t('discover.find.everywhere')}</option>
          {hoods.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className={field}>
        <span className={label}>{t('discover.find.when')}</span>
        <input
          type="datetime-local"
          className={control}
          value={start}
          onChange={(e) => setStart(e.target.value)}
          required
        />
      </label>
      <label className={field}>
        <span className={label}>{t('discover.find.duration')}</span>
        <select
          className={control}
          value={hours}
          onChange={(e) => setHours(Number(e.target.value))}
        >
          {DURATIONS.map((value) => (
            <option key={value} value={value}>
              {t('discover.find.hours', { count: value })}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className={buttonClass('primary', 'min-h-15 rounded-[1.25rem] px-8')}>
        {t('discover.find.submit')}
      </button>
    </form>
  )
}

function LotTable({ hits }: { hits: SearchHit[] }) {
  const { t } = useTranslation()
  const labels = useLotLabels()
  const nearest = [...hits]
    .sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0))
    .slice(0, 6)
  return (
    <div className="overflow-hidden rounded-card bg-surface shadow-sh-2">
      <table className="w-full text-left">
        <thead className="text-sm text-ink-3">
          <tr className="border-b border-line">
            <th className="px-5 py-3 font-semibold">{t('discover.list.lot')}</th>
            <th className="px-3 py-3 text-right font-semibold">{t('discover.list.perHour')}</th>
            <th className="hidden px-3 py-3 text-right font-semibold sm:table-cell">
              {t('discover.list.free')}
            </th>
            <th className="px-5 py-3 text-right font-semibold">{t('discover.list.distance')}</th>
          </tr>
        </thead>
        <tbody>
          {nearest.map((hit) => (
            <tr key={hit.locationId} className="border-b border-line last:border-0">
              <td className="px-5 py-3">
                <Link
                  to={lotPath(hit)}
                  state={{ hit }}
                  className="inline-flex min-h-11 items-center font-semibold text-ink"
                >
                  {hit.name}
                </Link>
              </td>
              <td className="tabular px-3 py-3 text-right font-bold">{labels.price(hit)}</td>
              <td className="hidden px-3 py-3 text-right text-ink-2 sm:table-cell">
                {labels.status(hit)}
              </td>
              <td className="tabular px-5 py-3 text-right text-ink-2">
                {t('discover.km', { km: labels.km(hit) })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function LanguageSwitch() {
  const { t, i18n } = useTranslation()
  return (
    <div role="group" aria-label={t('discover.lang')} className="flex gap-1">
      {['sq', 'en'].map((lng) => (
        <button
          key={lng}
          type="button"
          aria-pressed={i18n.language === lng}
          onClick={() => {
            document.documentElement.lang = lng
            void i18n.changeLanguage(lng)
          }}
          className={`grid size-11 place-items-center rounded-full text-sm font-bold uppercase ${
            i18n.language === lng ? 'bg-surface shadow-sh-1' : 'text-ink-3 hover:text-ink'
          }`}
        >
          {lng}
        </button>
      ))}
    </div>
  )
}

export function HomePage() {
  const { t } = useTranslation()
  const search = useCitySearch()
  const hits = useMemo(() => search.data ?? [], [search.data])
  const hoods = useMemo(() => neighbourhoods(hits), [hits])
  const labels = useLotLabels()
  const navigate = useNavigate()
  const [measureContent, contentBottom] = useContentBottom()
  const nearest = [...hits]
    .filter((hit) => freeSpots(hit) > 0)
    .sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0))[0]
  const free = hits.reduce((sum, hit) => sum + freeSpots(hit), 0)
  const padding = useMemo(
    () => ({ top: contentBottom + 24, bottom: 24, side: 48 }),
    [contentBottom],
  )

  const promises = [
    { Icon: ShieldCheck, title: t('discover.promise.held'), text: t('discover.promise.heldText') },
    { Icon: Clock3, title: t('discover.promise.extend'), text: t('discover.promise.extendText') },
    {
      Icon: ReceiptText,
      title: t('discover.promise.invoice'),
      text: t('discover.promise.invoiceText'),
    },
  ]
  const faq = [1, 2, 3, 4].map((n) => ({ q: t(`discover.faq.q${n}`), a: t(`discover.faq.a${n}`) }))

  const steps = [
    { title: t('discover.steps.find'), text: t('discover.steps.findText') },
    { title: t('discover.steps.book'), text: t('discover.steps.bookText') },
    { title: t('discover.steps.park'), text: t('discover.steps.parkText') },
  ]

  return (
    <>
      <section className="relative isolate -mt-18 flex min-h-dvh flex-col overflow-hidden pt-18 max-md:min-h-0 max-md:pb-72">
        <LotMap
          hits={hits}
          interactive={false}
          fitPadding={padding}
          onSelect={(hit) => navigate(lotPath(hit), { state: { hit } })}
          label={t('discover.mapLabel')}
          className="hero-map absolute inset-0 -z-10"
        />
        <div
          ref={measureContent}
          className="pointer-events-none mx-auto flex w-full max-w-6xl flex-col items-center gap-6 px-4 pt-[clamp(2rem,9vh,7rem)] text-center"
        >
          {free > 0 ? (
            <p className="inline-flex min-h-9 items-center rounded-full bg-surface px-4 text-sm font-semibold shadow-sh-1">
              {t('discover.hero.live', { count: free })}
            </p>
          ) : null}
          <h1 className="max-w-[13ch] font-display text-[clamp(2.75rem,5vw+1rem,5.25rem)] leading-[0.98] font-extrabold tracking-[-0.045em] text-balance">
            {t('discover.hero.line')}{' '}
            <span className="box-decoration-clone rounded-[0.18em] bg-lime px-[0.12em] text-lime-ink">
              {t('discover.hero.mark')}
            </span>
          </h1>
          <p className="max-w-[52ch] text-lg text-ink-3 sm:text-xl">{t('discover.hero.sub')}</p>
          <div className="pointer-events-auto flex w-full justify-center">
            <FindForm hoods={hoods.map((hood) => hood.name)} />
          </div>
          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2">
            {[
              { Icon: ShieldCheck, text: t('discover.proof.held') },
              { Icon: CreditCard, text: t('discover.proof.card') },
              { Icon: ReceiptText, text: t('discover.proof.invoice') },
            ].map(({ Icon, text }) => (
              <li
                key={text}
                className="inline-flex items-center gap-2 text-sm font-semibold text-ink-2"
              >
                <Icon aria-hidden className="size-4" />
                {text}
              </li>
            ))}
          </ul>
        </div>
        {nearest ? (
          <Link
            to={lotPath(nearest)}
            state={{ hit: nearest }}
            className="absolute bottom-8 left-[max(1rem,calc(50vw-36rem))] hidden w-[min(21.25rem,calc(100%-3rem))] flex-col gap-1 rounded-card bg-surface p-4 text-ink no-underline shadow-sh-2 transition-transform hover:-translate-y-0.5 md:flex"
          >
            <span className="flex items-baseline justify-between gap-3">
              <span className="truncate font-semibold">{nearest.name}</span>
              <span className="tabular shrink-0 font-extrabold">
                {labels.price(nearest)}
                <span className="text-sm font-semibold text-ink-3">
                  {t('discover.perHourShort')}
                </span>
              </span>
            </span>
            <span className="text-sm text-ink-3">
              {labels.status(nearest)}, {t('lot.distance', { km: labels.km(nearest) })}
            </span>
          </Link>
        ) : null}
      </section>

      <main className="mx-auto flex w-full max-w-6xl flex-col gap-24 px-4 py-20 sm:px-6">
        <section className="grid items-center gap-10 lg:grid-cols-[4fr_7fr]">
          <div className="flex flex-col items-start gap-4">
            <h2 className="font-display text-4xl font-extrabold tracking-[-0.035em] text-balance sm:text-5xl">
              {t('discover.list.title')}
            </h2>
            <p className="max-w-[48ch] text-lg text-ink-3">{t('discover.list.sub')}</p>
            <Link to="/map" className={buttonClass('dark', 'mt-2')}>
              {t('discover.list.openMap')}
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>
          {search.isSuccess && hits.length === 0 ? (
            <EmptyState>
              <span className="flex flex-col gap-1">
                <span className="font-semibold text-ink">{t('discover.empty')}</span>
                <span>{t('discover.emptyHint')}</span>
              </span>
            </EmptyState>
          ) : (
            <LotTable hits={hits} />
          )}
        </section>

        <section className="flex flex-col gap-8">
          <h2 className="max-w-[20ch] font-display text-4xl font-extrabold tracking-[-0.035em] text-balance sm:text-5xl">
            {t('discover.steps.title')}
          </h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {steps.map((step, index) => (
              <li
                key={step.title}
                className="flex flex-col gap-2 rounded-card bg-surface p-6 shadow-sh-1"
              >
                <span className="mb-2 grid size-11 place-items-center rounded-full bg-lime text-lg font-extrabold text-lime-ink">
                  {index + 1}
                </span>
                <h3 className="font-display text-xl font-extrabold tracking-[-0.02em]">
                  {step.title}
                </h3>
                <p className="text-ink-3">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="grid gap-10 lg:grid-cols-[5fr_7fr]">
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-4xl font-extrabold tracking-[-0.035em] text-balance sm:text-5xl">
              {t('discover.promise.title')}
            </h2>
            <p className="max-w-[44ch] text-lg text-ink-3">{t('discover.promise.text')}</p>
          </div>
          <ul className="flex flex-col">
            {promises.map(({ Icon, title, text }) => (
              <li
                key={title}
                className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-4 border-b border-line py-6 first:pt-0 last:border-0"
              >
                <span className="grid size-11 place-items-center rounded-control bg-surface shadow-sh-1">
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

        {hoods.length > 0 ? (
          <section className="flex flex-col gap-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 className="font-display text-4xl font-extrabold tracking-[-0.035em] sm:text-5xl">
                {t('discover.hoods.title')}
              </h2>
              <Link to="/map" className={buttonClass('secondary')}>
                {t('discover.list.openMap')}
              </Link>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {hoods.slice(0, 6).map((hood) => (
                <li key={hood.name}>
                  <Link
                    to={`/neighbourhood/${encodeURIComponent(hood.name)}`}
                    className="flex flex-col gap-2 rounded-card bg-surface p-6 text-ink no-underline shadow-sh-1 transition-shadow hover:shadow-sh-2"
                  >
                    <span className="text-lg font-extrabold tracking-[-0.02em]">{hood.name}</span>
                    <span className="flex items-center justify-between gap-3 text-ink-3">
                      <span>{t('discover.hoods.lots', { count: hood.lots.length })}</span>
                      {hood.cheapest ? (
                        <span className="tabular font-semibold text-ink">
                          {t('discover.hoods.from', { price: labels.price(hood.cheapest) })}
                        </span>
                      ) : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="grid items-center gap-10 rounded-card bg-ink p-8 text-surface sm:p-12 lg:grid-cols-[1.1fr_1fr]">
          <div className="flex flex-col items-start gap-4">
            <h2 className="font-display text-4xl font-extrabold tracking-[-0.035em] text-balance text-surface sm:text-5xl">
              {t('discover.owners.title')}
            </h2>
            <p className="max-w-[44ch] text-lg text-ink-muted">{t('discover.owners.text')}</p>
            <div className="mt-2 flex flex-wrap gap-3">
              <Link to="/owner/listings/new" className={buttonClass('primary')}>
                {t('discover.owners.list')}
              </Link>
              <Link to="/owners" className={buttonClass('ghost', 'text-surface hover:bg-ink-2')}>
                {t('discover.owners.how')}
              </Link>
            </div>
          </div>
          <ul className="flex flex-col gap-4">
            {[t('discover.owners.point1'), t('discover.owners.point2')].map((point) => (
              <li key={point} className="flex items-start gap-3 text-lg">
                <Check aria-hidden className="mt-1 size-5 shrink-0 text-lime" />
                {point}
              </li>
            ))}
          </ul>
        </section>

        <section className="grid gap-10 lg:grid-cols-[5fr_7fr]">
          <h2 className="font-display text-4xl font-extrabold tracking-[-0.035em] text-balance sm:text-5xl">
            {t('discover.faq.title')}
          </h2>
          <div>
            {faq.map((item) => (
              <details key={item.q} className="group border-t border-line last:border-b">
                <summary className="flex min-h-17 cursor-pointer list-none items-center justify-between gap-4 font-display text-lg font-bold tracking-[-0.015em] [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <ChevronDown
                    aria-hidden
                    className="size-5 shrink-0 transition-transform group-open:rotate-180"
                  />
                </summary>
                <p className="max-w-[60ch] pb-6 text-ink-3">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-paper-2">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[2fr_1fr_1fr]">
          <div className="flex flex-col items-start gap-3">
            <Logo />
            <p className="text-ink-3">{t('discover.footer')}</p>
            <HealthBadge />
          </div>
          <nav aria-label={t('discover.cols.drivers')} className="flex flex-col items-start gap-1">
            <p className="font-semibold">{t('discover.cols.drivers')}</p>
            <Link to="/map" className="inline-flex min-h-11 min-w-11 items-center">
              {t('nav.map')}
            </Link>
            <Link to="/bookings" className="inline-flex min-h-11 min-w-11 items-center">
              {t('bookings:nav.bookings')}
            </Link>
          </nav>
          <nav aria-label={t('discover.cols.owners')} className="flex flex-col items-start gap-1">
            <p className="font-semibold">{t('discover.cols.owners')}</p>
            <Link to="/owners" className="inline-flex min-h-11 min-w-11 items-center">
              {t('discover.owners.how')}
            </Link>
            <Link to="/owner/listings/new" className="inline-flex min-h-11 min-w-11 items-center">
              {t('discover.owners.list')}
            </Link>
            <Link to="/owner" className="inline-flex min-h-11 min-w-11 items-center">
              {t('discover.cols.dashboard')}
            </Link>
          </nav>
        </div>
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 border-t border-line px-4 py-6 sm:px-6">
          <p className="text-sm text-ink-3">© {new Date().getFullYear()} GjejVend, Prishtinë</p>
          <LanguageSwitch />
        </div>
      </footer>
    </>
  )
}
