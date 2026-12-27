import { useMutation, useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/api/http'
import { usePagedList } from '@/lib/paging'

export function usePayBooking() {
  return useMutation({
    mutationFn: (bookingId: string) =>
      unwrap(
        api.POST('/api/payments/bookings/{bookingId}/pay', { params: { path: { bookingId } } }),
      ),
  })
}

export function usePaidBookings() {
  return usePagedList(['payments', 'invoices'], (paging) =>
    unwrap(api.GET('/api/payments/invoices', { params: { query: paging } })),
  )
}

export function useOpenInvoice() {
  return useMutation({
    mutationFn: ({ bookingId, paymentId }: { bookingId: string; paymentId?: string }) =>
      unwrap(
        api.GET('/api/payments/bookings/{bookingId}/invoice', {
          params: { path: { bookingId }, query: { paymentId } },
        }),
      ),
  })
}

export function useRefundPreview(bookingId: string) {
  return useQuery({
    queryKey: ['payments', 'refund-preview', bookingId],
    queryFn: () =>
      unwrap(
        api.GET('/api/payments/bookings/{bookingId}/refund-preview', {
          params: { path: { bookingId } },
        }),
      ),
  })
}
