import { X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

const EXIT_MS = 150

type SheetProps = { open: boolean; title: string; onClose: () => void; children: ReactNode }

export function Sheet({ open, title, onClose, children }: SheetProps) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const [mounted, setMounted] = useState(open)
  if (open && !mounted) setMounted(true)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) element.showModal?.()
    if (!open && element.open) element.close?.()
    if (open) return
    const unmount = setTimeout(() => setMounted(false), EXIT_MS)
    return () => clearTimeout(unmount)
  }, [open])

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-label={title}
      className="sheet m-0 mt-auto max-h-[calc(100dvh-4rem)] w-full max-w-none overflow-y-auto rounded-t-card bg-surface px-4 pt-2 pb-6 text-ink shadow-sh-2 sm:m-auto sm:max-w-md sm:rounded-card sm:p-6"
    >
      {mounted && (
        <div className="flex flex-col gap-6">
          <span aria-hidden className="mx-auto h-1.5 w-10 rounded-full bg-line-strong sm:hidden" />
          <div className="flex items-start justify-between gap-4">
            <h2 className="pt-2 font-display text-2xl font-extrabold tracking-[-0.025em]">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  )
}
