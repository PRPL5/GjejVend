import { useEffect, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui'

export function PriceBar({
  price,
  cardRef,
}: {
  price: string
  cardRef: RefObject<HTMLElement | null>
}) {
  const { t } = useTranslation('listings')
  const [cardInView, setCardInView] = useState(true)

  useEffect(() => {
    if (!cardRef.current) return
    const observer = new IntersectionObserver(([entry]) =>
      setCardInView(entry?.isIntersecting ?? true),
    )
    observer.observe(cardRef.current)
    return () => observer.disconnect()
  }, [cardRef])

  function goToCard() {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    cardRef.current?.focus({ preventScroll: true })
    cardRef.current?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' })
  }

  return (
    <section
      aria-label={t('book.book')}
      inert={cardInView}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-opacity duration-(--duration-enter) ease-(--ease-out) inert:pointer-events-none inert:opacity-0 sm:px-6 lg:hidden"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
        <p className="flex items-baseline gap-1">
          <span className="tabular font-display text-2xl font-extrabold tracking-[-0.03em]">
            {price}
          </span>
          <span className="text-ink-3">{t('book.perHour')}</span>
        </p>
        <Button onClick={goToCard}>{t('book.book')}</Button>
      </div>
    </section>
  )
}
