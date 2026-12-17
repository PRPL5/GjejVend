import { useQueryClient } from '@tanstack/react-query'
import { WifiOff } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

export function useOnline() {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  )
}

export function OfflineBanner() {
  const { t } = useTranslation()
  const online = useOnline()
  const queryClient = useQueryClient()
  if (online) return null
  return (
    <div className="mx-auto mt-3 w-full max-w-5xl px-3 sm:px-4">
      <div
        role="alert"
        className="flex items-start gap-3 rounded-2xl bg-warning-tint p-4 text-warning"
      >
        <WifiOff aria-hidden className="mt-0.5 size-5 shrink-0" />
        <div className="flex flex-col gap-1">
          <p className="font-bold">{t('common.offline.title')}</p>
          <p>{t('common.offline.body')}</p>
          <button
            type="button"
            onClick={() => void queryClient.refetchQueries({ type: 'active' })}
            className="min-h-11 self-start font-semibold underline underline-offset-3"
          >
            {t('common.offline.retry')}
          </button>
        </div>
      </div>
    </div>
  )
}
