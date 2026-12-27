import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/lib/toast'

const OFFLINE = 'offline'

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

export function useOfflineToast() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const online = useSyncExternalStore(subscribe, () => navigator.onLine)

  useEffect(() => {
    if (online) return
    toast.warning(`${t('common.offline.title')}. ${t('common.offline.body')}`, {
      id: OFFLINE,
      sticky: true,
      action: {
        label: t('common.offline.retry'),
        run: () => void queryClient.refetchQueries({ type: 'active' }),
      },
    })
    return () => toast.dismiss(OFFLINE)
  }, [online, t, queryClient])
}
