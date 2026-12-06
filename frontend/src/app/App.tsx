import { pageClass } from '@/components/ui'
import { HealthBadge } from '@/features/health/HealthBadge'

export default function App() {
  return (
    <main
      className={`${pageClass} min-h-[calc(100dvh-5rem)] items-center justify-center text-center`}
    >
      <div className="flex flex-col items-center gap-5">
        <h1 className="font-display text-6xl leading-[0.98] font-extrabold tracking-[-0.045em] sm:text-8xl">
          Gjej
          <span className="ml-[0.06em] rounded-[0.18em] bg-lime px-[0.12em] text-lime-ink">
            Vend
          </span>
        </h1>
        <p className="max-w-[52ch] text-lg text-ink-3 sm:text-xl">
          Gjej parkingun tënd në Prishtinë.
        </p>
      </div>
      <HealthBadge />
    </main>
  )
}
