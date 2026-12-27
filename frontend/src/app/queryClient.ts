import { MutationCache, QueryClient, type DefaultOptions } from '@tanstack/react-query'
import { ApiError } from '@/api/http'
import { useSession } from '@/features/auth/session'
import { forgetSavedTickets } from '@/features/booking/bookingsApi'
import i18n from '@/i18n'
import { errorMessage } from '@/lib/errorMessage'
import { toast } from '@/lib/toast'

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: { success?: string; ownErrors?: boolean }
  }
}

const MAX_RETRIES = 3

export function shouldRetry(failures: number, error: Error): boolean {
  const refused = error instanceof ApiError && error.status >= 400 && error.status < 500
  return !refused && failures < MAX_RETRIES
}

export const createQueryClient = (queries: DefaultOptions['queries'] = { retry: shouldRetry }) =>
  new QueryClient({
    defaultOptions: { queries },
    mutationCache: new MutationCache({
      onSuccess: (_result, _input, _context, { meta }) => {
        if (meta?.success) toast.success(i18n.t(meta.success))
      },
      onError: (error, _input, _context, { meta }) => {
        if (!meta?.ownErrors) toast.error(errorMessage(error))
      },
    }),
  })

export const queryClient = createQueryClient()

useSession.subscribe((state, previous) => {
  if (state.session?.email === previous.session?.email) return
  queryClient.clear()
  forgetSavedTickets()
})
