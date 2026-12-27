import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from '@/api/http'
import type { components } from '@/api/generated/schema'
import { useSession } from '@/features/auth/session'
import { change, useOptimisticMutation } from '@/lib/optimistic'
import { editList, usePagedList, type Paged } from '@/lib/paging'

export type Schemas = components['schemas']

type Loaded<T, Nullable extends keyof T = never> = {
  [K in keyof T]-?: K extends Nullable ? T[K] : NonNullable<T[K]>
}

export type BookingStatus = Schemas['BookingStatus']
export type VehicleType = Schemas['VehicleType']
export type Ticket = Loaded<
  Schemas['TicketView'],
  | 'arrivalInstructions'
  | 'accessInstructions'
  | 'spaceLabel'
  | 'expiresAt'
  | 'ticketToken'
  | 'checkedInAt'
  | 'checkedOutAt'
  | 'cancelledAt'
  | 'cancellationReason'
>
export type BookingSummary = Loaded<Schemas['BookingSummary']>
export type Arrival = Loaded<Schemas['ArrivalView'], 'spaceLabel' | 'checkedInAt' | 'checkedOutAt'>
export type CheckoutPreview = Loaded<Schemas['CheckoutPreview'], 'defaultVehicle'>
export type OwnerReview = Loaded<
  Schemas['OwnerReviewView'],
  'comment' | 'providerResponse' | 'respondedAt'
>
export type Favorite = Loaded<Schemas['FavoriteView'], 'neighbourhood' | 'ratingAverage'>
export type Notification = Loaded<Schemas['NotificationView'], 'entityType' | 'entityId' | 'readAt'>
export type ExtensionCheckout = Loaded<Schemas['ExtendBookingResult'], 'checkoutUrl'>

const keys = {
  bookings: ['bookings'] as const,
  bookingLists: ['bookings', 'list'] as const,
  ticket: (id: string) => ['bookings', 'ticket', id] as const,
  preview: (locationId: string, startsAt: string, endsAt: string) =>
    ['preview', locationId, startsAt, endsAt] as const,
  arrivals: ['arrivals'] as const,
  ownerReviews: ['owner-reviews'] as const,
  notifications: ['notifications'] as const,
  notificationList: ['notifications', 'list'] as const,
  unreadNotifications: ['notifications', 'unread'] as const,
  favorites: ['favorites'] as const,
  favoriteList: ['favorites', 'list'] as const,
  favorite: (locationId: string) => ['favorites', 'status', locationId] as const,
}

const TICKET_STORAGE_PREFIX = 'gjejvend:ticket:'
const ticketStorageKey = (id: string) => `${TICKET_STORAGE_PREFIX}${id}`

export function forgetSavedTickets() {
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith(TICKET_STORAGE_PREFIX)) localStorage.removeItem(key)
  } catch {
    return
  }
}

function readSavedTicket(id: string): Ticket | undefined {
  try {
    const saved = localStorage.getItem(ticketStorageKey(id))
    return saved ? (JSON.parse(saved) as Ticket) : undefined
  } catch {
    return undefined
  }
}

function saveTicket(ticket: Ticket) {
  try {
    localStorage.setItem(ticketStorageKey(ticket.id), JSON.stringify(ticket))
  } catch {
    return
  }
}

function useSignedIn() {
  return useSession((s) => s.session !== null)
}

export function useCheckoutPreview(
  locationId: string,
  startsAt: string,
  endsAt: string,
  enabled: boolean,
) {
  const signedIn = useSignedIn()
  return useQuery({
    queryKey: keys.preview(locationId, startsAt, endsAt),
    queryFn: () =>
      unwrap(
        api.GET('/bookings/preview', {
          params: { query: { LocationId: locationId, StartsAt: startsAt, EndsAt: endsAt } },
        }),
      ) as Promise<CheckoutPreview>,
    enabled: enabled && signedIn,
    retry: false,
  })
}

export function useCreateBooking() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: Schemas['CreateBookingRequest']) =>
      unwrap(api.POST('/bookings', { body })) as Promise<Ticket>,
    onSuccess: (ticket) => {
      saveTicket(ticket)
      queryClient.setQueryData(keys.ticket(ticket.id), ticket)
      void queryClient.invalidateQueries({ queryKey: keys.bookingLists })
    },
    meta: { ownErrors: true },
  })
}

export function useMyBookings(open: boolean) {
  return usePagedList(
    [...keys.bookingLists, open ? 'open' : 'past'],
    (paging) =>
      unwrap(api.GET('/bookings', { params: { query: { open, ...paging } } })) as Promise<
        Paged<BookingSummary>
      >,
    { enabled: useSignedIn() },
  )
}

export function useTicket(id: string) {
  return useQuery({
    queryKey: keys.ticket(id),
    queryFn: async () => {
      const ticket = (await unwrap(
        api.GET('/bookings/{id}', { params: { path: { id } } }),
      )) as Ticket
      saveTicket(ticket)
      return ticket
    },
    initialData: () => readSavedTicket(id),
    initialDataUpdatedAt: 0,
    enabled: useSignedIn(),
    refetchInterval: 60_000,
  })
}

function useTicketMutation<TBody, TResult>(id: string, run: (body: TBody) => Promise<TResult>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: run,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.bookings })
      void queryClient.invalidateQueries({ queryKey: keys.arrivals })
      void queryClient.invalidateQueries({ queryKey: keys.notifications })
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: keys.ticket(id) }),
  })
}

export function useExtendBooking(id: string) {
  return useTicketMutation(
    id,
    (endsAt: string) =>
      unwrap(
        api.POST('/bookings/{id}/extend', { params: { path: { id } }, body: { endsAt } }),
      ) as Promise<ExtensionCheckout>,
  )
}

export function useCancelBooking(id: string) {
  return useTicketMutation(id, (reason: string) =>
    unwrap(
      api.POST('/bookings/{id}/cancel', {
        params: { path: { id } },
        body: { reason: reason.trim() || null },
      }),
    ),
  )
}

export function useReviewBooking(id: string) {
  return useOptimisticMutation({
    mutationKey: keys.ticket(id),
    mutationFn: (body: Schemas['ReviewRequest']) =>
      unwrap(api.POST('/bookings/{id}/review', { params: { path: { id } }, body })),
    changes: () => [change<Ticket>(keys.ticket(id), (ticket) => ({ ...ticket, hasReview: true }))],
    refresh: [keys.ticket(id)],
    meta: { success: 'bookings:review.thanks' },
  })
}

export function useArrivals(from: string, to: string) {
  return usePagedList(
    [...keys.arrivals, from, to],
    (paging) =>
      unwrap(
        api.GET('/owner/arrivals', { params: { query: { From: from, To: to, ...paging } } }),
      ) as Promise<Paged<Arrival>>,
    { enabled: useSignedIn(), refetchInterval: 30_000 },
  )
}

type DeskAction =
  | { kind: 'check-in' | 'check-out'; bookingId: string }
  | { kind: 'scan-in' | 'scan-out'; locationId: string; token: string }

const deskStatuses: Record<string, BookingStatus> = {
  'check-in': 'Active',
  'check-out': 'Completed',
}

export function useDeskAction() {
  return useOptimisticMutation({
    mutationKey: keys.arrivals,
    mutationFn: (action: DeskAction): Promise<Arrival> => {
      switch (action.kind) {
        case 'check-in':
          return unwrap(
            api.POST('/bookings/{id}/check-in', { params: { path: { id: action.bookingId } } }),
          ) as Promise<Arrival>
        case 'check-out':
          return unwrap(
            api.POST('/bookings/{id}/check-out', { params: { path: { id: action.bookingId } } }),
          ) as Promise<Arrival>
        case 'scan-in':
          return unwrap(
            api.POST('/bookings/check-in', {
              body: { locationId: action.locationId, token: action.token },
            }),
          ) as Promise<Arrival>
        case 'scan-out':
          return unwrap(
            api.POST('/bookings/check-out', {
              body: { locationId: action.locationId, token: action.token },
            }),
          ) as Promise<Arrival>
      }
    },
    changes: (action) => {
      if (!('bookingId' in action)) return []
      const status = deskStatuses[action.kind]!
      return [
        change(
          keys.arrivals,
          editList<Arrival>((arrivals) =>
            arrivals.map((arrival) =>
              arrival.id === action.bookingId ? { ...arrival, status } : arrival,
            ),
          ),
        ),
      ]
    },
    refresh: [keys.arrivals],
  })
}

export function useOwnerReviews() {
  return usePagedList(
    keys.ownerReviews,
    (paging) =>
      unwrap(api.GET('/owner/reviews', { params: { query: paging } })) as Promise<
        Paged<OwnerReview>
      >,
    { enabled: useSignedIn() },
  )
}

export function useRespondToReview() {
  return useOptimisticMutation({
    mutationKey: keys.ownerReviews,
    mutationFn: ({ id, response }: { id: string; response: string }) =>
      unwrap(api.POST('/reviews/{id}/response', { params: { path: { id } }, body: { response } })),
    changes: ({ id, response }) => [
      change(
        keys.ownerReviews,
        editList<OwnerReview>((reviews) =>
          reviews.map((review) =>
            review.id === id ? { ...review, providerResponse: response } : review,
          ),
        ),
      ),
    ],
    refresh: [keys.ownerReviews],
  })
}

export function useNotifications() {
  return usePagedList(
    keys.notificationList,
    (paging) =>
      unwrap(api.GET('/me/notifications', { params: { query: paging } })) as Promise<
        Paged<Notification>
      >,
    { enabled: useSignedIn(), refetchInterval: 60_000 },
  )
}

export function useUnreadCount() {
  const unread = useQuery({
    queryKey: keys.unreadNotifications,
    queryFn: () => unwrap(api.GET('/me/notifications/unread-count')),
    enabled: useSignedIn(),
    refetchInterval: 60_000,
  })
  return unread.data?.count ?? 0
}

export function useMarkNotificationsRead() {
  return useOptimisticMutation({
    mutationKey: keys.notifications,
    mutationFn: (id: string | null) =>
      id
        ? unwrap(api.POST('/me/notifications/{id}/read', { params: { path: { id } } }))
        : unwrap(api.POST('/me/notifications/read-all')),
    changes: (id) => [
      change(
        keys.notificationList,
        editList<Notification>((items) =>
          items.map((item) =>
            id === null || item.id === id
              ? { ...item, readAt: item.readAt ?? new Date().toISOString() }
              : item,
          ),
        ),
      ),
      change<Schemas['UnreadNotifications']>(keys.unreadNotifications, ({ count = 0 }) => ({
        count: id === null ? 0 : Math.max(0, count - 1),
      })),
    ],
    refresh: [keys.notifications],
  })
}

export function useFavorites() {
  return usePagedList(
    keys.favoriteList,
    (paging) =>
      unwrap(api.GET('/me/favorites', { params: { query: paging } })) as Promise<Paged<Favorite>>,
    { enabled: useSignedIn() },
  )
}

export function useIsFavorite(locationId: string) {
  return useQuery({
    queryKey: keys.favorite(locationId),
    queryFn: () =>
      unwrap(api.GET('/me/favorites/{locationId}', { params: { path: { locationId } } })),
    enabled: useSignedIn(),
  })
}

export function useToggleFavorite() {
  return useOptimisticMutation({
    mutationKey: keys.favorites,
    mutationFn: ({ locationId, saved }: { locationId: string; saved: boolean }) =>
      saved
        ? unwrap(api.DELETE('/me/favorites/{locationId}', { params: { path: { locationId } } }))
        : unwrap(api.PUT('/me/favorites/{locationId}', { params: { path: { locationId } } })),
    changes: ({ locationId, saved }) => [
      change(
        keys.favoriteList,
        editList<Favorite>((items) =>
          saved ? items.filter((item) => item.locationId !== locationId) : items,
        ),
      ),
      change<Schemas['FavoriteStatus']>(keys.favorite(locationId), () => ({ saved: !saved })),
    ],
    refresh: [keys.favorites],
  })
}
