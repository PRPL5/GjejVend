import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from '@/api/http'
import type { components } from '@/api/generated/schema'

export type TestCheckout = components['schemas']['TestCheckoutDetails']

const key = (reference: string) => ['test-checkout', reference] as const

export function useTestCheckout(reference: string) {
  return useQuery({
    queryKey: key(reference),
    queryFn: () =>
      unwrap(
        api.GET('/api/payments/test-checkout/{reference}', { params: { path: { reference } } }),
      ),
  })
}

export function usePayTestCheckout(reference: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/api/payments/test-checkout/{reference}/pay', {
          params: { path: { reference } },
        }),
      ),
    onSuccess: (result) => {
      queryClient.setQueryData(key(reference), result)
      return queryClient.invalidateQueries({ queryKey: ['bookings'] })
    },
  })
}
