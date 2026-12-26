import { QueryClient } from '@tanstack/react-query'
import { ApiError } from '@/api/http'
import { useSession } from '@/features/auth/session'
import { forgetSavedTickets } from '@/features/booking/bookingsApi'

const MAX_RETRIES = 3

export function shouldRetry(failures: number, error: Error): boolean {
  const refused = error instanceof ApiError && error.status >= 400 && error.status < 500
  return !refused && failures < MAX_RETRIES
}

export const queryClient = new QueryClient({ defaultOptions: { queries: { retry: shouldRetry } } })

useSession.subscribe((state, previous) => {
  if (state.session?.email === previous.session?.email) return
  queryClient.clear()
  forgetSavedTickets()
})
