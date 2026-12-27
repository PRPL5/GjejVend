import { CircleAlert, CircleCheck, TriangleAlert, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast, useToasts, type Toast } from '@/lib/toast'

const LIFETIME_MS = { success: 5_000, warning: 8_000, error: 8_000 }

const tones = {
  success: { Icon: CircleCheck, color: 'text-available' },
  warning: { Icon: TriangleAlert, color: 'text-warning' },
  error: { Icon: CircleAlert, color: 'text-danger' },
}

function ToastItem({ item }: { item: Toast }) {
  const { t } = useTranslation()
  const [held, setHeld] = useState(false)
  const { Icon, color } = tones[item.tone]

  useEffect(() => {
    if (item.sticky || held) return
    const timer = setTimeout(() => toast.dismiss(item.id), LIFETIME_MS[item.tone])
    return () => clearTimeout(timer)
  }, [item, held])

  return (
    <div
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-line bg-surface py-1 pr-1 pl-4 text-ink shadow-sh-2 transition-[opacity,translate] duration-(--duration-enter) ease-(--ease-out) starting:-translate-y-2 starting:opacity-0"
    >
      <Icon aria-hidden className={`mt-3 size-5 shrink-0 ${color}`} />
      <div
        role={item.tone === 'error' ? 'alert' : 'status'}
        className="flex min-w-0 flex-1 flex-col items-start py-2.5"
      >
        <p>{item.message}</p>
        {item.action ? (
          <button
            type="button"
            onClick={() => {
              if (!item.sticky) toast.dismiss(item.id)
              item.action?.run()
            }}
            className="min-h-11 font-semibold underline underline-offset-3"
          >
            {item.action.label}
          </button>
        ) : null}
      </div>
      <button
        type="button"
        aria-label={t('common.dismiss')}
        onClick={() => toast.dismiss(item.id)}
        className="grid size-11 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-paper-2 hover:text-ink"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  )
}

export function Toaster() {
  const toasts = useToasts((state) => state.toasts)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = list.current
    if (!element?.showPopover) return
    element.hidePopover()
    if (toasts.length > 0 && document.querySelector('dialog[open]')) element.showPopover()
  }, [toasts])

  return (
    <div
      ref={list}
      popover="manual"
      style={{ display: 'flex' }}
      className="pointer-events-none fixed inset-x-0 top-20 bottom-auto z-50 m-0 mx-auto w-full max-w-md flex-col gap-2 overflow-visible border-0 bg-transparent px-4 py-0 print:hidden"
    >
      {toasts.map((item) => (
        <ToastItem key={item.id} item={item} />
      ))}
    </div>
  )
}
