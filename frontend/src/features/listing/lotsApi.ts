import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError, unwrap } from '@/api/http'
import type { components } from '@/api/generated/schema'
import { getAccessToken } from '@/lib/auth'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env'

type Schemas = components['schemas']

export type Lot = Schemas['ListingResponse'] & { id: string }
export type LotRequest = Schemas['ListingRequest']
export type ListingStatus = Schemas['ListingStatus']
export type Rate = Schemas['RateResponse']
export type RateRequest = Schemas['RateRequest']
export type DayHours = Schemas['DayHoursDto']
export type Override = Schemas['OverrideResponse']
export type OverrideRequest = Schemas['OverrideRequest']
export type OverrideKind = Schemas['OverrideKind']
export type Space = Schemas['SpaceResponse']
export type SpaceRequest = Schemas['SpaceRequest']
export type VehicleType = Schemas['VehicleType']
export type Amenity = Schemas['AmenityResponse']
export type LotFeatures = Schemas['LotFeaturesResponse']
export type Photo = Schemas['PhotoResponse']
export type ReviewStatus = Schemas['ReviewStatusResponse']

export const VEHICLE_TYPES: VehicleType[] = ['Car', 'Motorcycle', 'Van', 'Suv']

/** Query keys of one lot, so a save refreshes exactly what it changed. */
export const lotKeys = {
  mine: ['lots', 'mine'] as const,
  lot: (id: string) => ['lots', id] as const,
  part: (id: string, part: string) => ['lots', id, part] as const,
}

const path = (locationId: string) => ({ params: { path: { locationId } } })

export function useMyLots() {
  return useQuery({
    queryKey: lotKeys.mine,
    queryFn: async () => (await unwrap(api.GET('/api/listings/mine'))) as Lot[],
  })
}

export function useLot(id: string) {
  return useQuery({
    queryKey: lotKeys.lot(id),
    queryFn: async () =>
      (await unwrap(api.GET('/api/listings/{id}', { params: { path: { id } } }))) as Lot,
  })
}

export function useRates(locationId: string) {
  return useQuery({
    queryKey: lotKeys.part(locationId, 'rates'),
    queryFn: () => unwrap(api.GET('/api/listings/{locationId}/rates', path(locationId))),
  })
}

export function useHours(locationId: string) {
  return useQuery({
    queryKey: lotKeys.part(locationId, 'hours'),
    queryFn: () => unwrap(api.GET('/api/listings/{locationId}/hours', path(locationId))),
  })
}

export function useOverrides(locationId: string) {
  return useQuery({
    queryKey: lotKeys.part(locationId, 'overrides'),
    queryFn: () => unwrap(api.GET('/api/listings/{locationId}/overrides', path(locationId))),
  })
}

export function useSpaces(locationId: string, enabled: boolean) {
  return useQuery({
    queryKey: lotKeys.part(locationId, 'spaces'),
    queryFn: () => unwrap(api.GET('/api/listings/{locationId}/spaces', path(locationId))),
    enabled,
  })
}

export function useAmenities() {
  return useQuery({
    queryKey: ['amenities'],
    queryFn: () => unwrap(api.GET('/api/amenities')),
    staleTime: Infinity,
  })
}

export function useFeatures(locationId: string) {
  return useQuery({
    queryKey: lotKeys.part(locationId, 'features'),
    queryFn: () => unwrap(api.GET('/api/listings/{locationId}/features', path(locationId))),
  })
}

export function useLotPhotos(locationId: string) {
  return useQuery({
    queryKey: lotKeys.part(locationId, 'photos'),
    queryFn: () => unwrap(api.GET('/api/listings/{locationId}/photos', path(locationId))),
  })
}

export type PublicLot = Schemas['PublicListingResponse']
export type LotReview = Schemas['LocationReviewView']

/** A published lot for the parking page (no access instructions, those are only on the ticket). */
export function usePublicLot(id: string) {
  return useQuery({
    queryKey: ['public-lot', id],
    queryFn: () => unwrap(api.GET('/api/listings/{id}/public', { params: { path: { id } } })),
  })
}

/** The total for a stay, from the same database function a booking uses (IPricingQuery). */
export function useQuote(locationId: string, from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: ['quote', locationId, from, to],
    queryFn: () =>
      unwrap(
        api.GET('/api/listings/{locationId}/quote', {
          params: { path: { locationId }, query: { from, to } },
        }),
      ),
    enabled,
  })
}

/** Open state and free spots for a stay (IAvailabilityService); waits until the stay is valid. */
export function useStayAvailability(locationId: string, from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: ['availability', locationId, from, to],
    queryFn: () =>
      unwrap(
        api.GET('/api/listings/{locationId}/availability', {
          params: { path: { locationId }, query: { from, to } },
        }),
      ),
    enabled,
  })
}

/** Reviews of a lot, newest first (M2 owns reviews; the parking page shows one). */
export function useLotReviews(locationId: string) {
  return useQuery({
    queryKey: ['lot-reviews', locationId],
    queryFn: () => unwrap(api.GET('/reviews', { params: { query: { locationId } } })),
  })
}

export type Occupancy = Schemas['OccupancyResponse']

export function useOccupancy(locationId: string, enabled = true) {
  return useQuery({
    queryKey: lotKeys.part(locationId, 'occupancy'),
    queryFn: () => unwrap(api.GET('/api/listings/{locationId}/occupancy', path(locationId))),
    enabled,
  })
}

/**
 * Sets how many spots cars that did not book are using right now. The value is absolute, so a
 * repeated or late request never counts a car twice. Search and checkout see the change at once.
 */
export function useSetOccupancy(locationId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (offlineOccupied: number) =>
      unwrap(
        api.PATCH('/api/listings/{locationId}/occupancy', {
          ...path(locationId),
          body: { offlineOccupied },
        }),
      ),
    onSuccess: async (occupancy) => {
      client.setQueryData(lotKeys.part(locationId, 'occupancy'), occupancy)
      await client.invalidateQueries({ queryKey: ['search'] })
    },
  })
}

export function useReviewStatus(locationId: string) {
  return useQuery({
    queryKey: lotKeys.part(locationId, 'review'),
    queryFn: () => unwrap(api.GET('/api/listings/{locationId}/review', path(locationId))),
  })
}

/** A save for one part of a lot; on success it refreshes that part (and the lot list). */
function useLotMutation<T>(locationId: string, part: string, save: (input: T) => Promise<unknown>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: save,
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: lotKeys.part(locationId, part) }),
        client.invalidateQueries({ queryKey: ['search'] }),
      ])
    },
  })
}

export function useUpdateLot(locationId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: LotRequest) =>
      unwrap(api.PUT('/api/listings/{id}', { params: { path: { id: locationId } }, body })),
    onSuccess: async (lot) => {
      client.setQueryData(lotKeys.lot(locationId), lot)
      await Promise.all([
        client.invalidateQueries({ queryKey: lotKeys.mine }),
        client.invalidateQueries({ queryKey: ['search'] }),
      ])
    },
  })
}

export function useAddRate(locationId: string) {
  return useLotMutation(locationId, 'rates', (body: RateRequest) =>
    unwrap(api.POST('/api/listings/{locationId}/rates', { ...path(locationId), body })),
  )
}

export function useSaveHours(locationId: string) {
  return useLotMutation(locationId, 'hours', (body: DayHours[]) =>
    unwrap(api.PUT('/api/listings/{locationId}/hours', { ...path(locationId), body })),
  )
}

export function useAddOverride(locationId: string) {
  return useLotMutation(locationId, 'overrides', (body: OverrideRequest) =>
    unwrap(api.POST('/api/listings/{locationId}/overrides', { ...path(locationId), body })),
  )
}

export function useDeleteOverride(locationId: string) {
  return useLotMutation(locationId, 'overrides', (overrideId: string) =>
    unwrap(
      api.DELETE('/api/listings/{locationId}/overrides/{overrideId}', {
        params: { path: { locationId, overrideId } },
      }),
    ),
  )
}

export function useAddSpace(locationId: string) {
  return useLotMutation(locationId, 'spaces', (body: SpaceRequest) =>
    unwrap(api.POST('/api/listings/{locationId}/spaces', { ...path(locationId), body })),
  )
}

export function useUpdateSpace(locationId: string) {
  return useLotMutation(locationId, 'spaces', ({ id, ...body }: SpaceRequest & { id: string }) =>
    unwrap(
      api.PUT('/api/listings/{locationId}/spaces/{spaceId}', {
        params: { path: { locationId, spaceId: id } },
        body,
      }),
    ),
  )
}

export function useDeleteSpace(locationId: string) {
  return useLotMutation(locationId, 'spaces', (spaceId: string) =>
    unwrap(
      api.DELETE('/api/listings/{locationId}/spaces/{spaceId}', {
        params: { path: { locationId, spaceId } },
      }),
    ),
  )
}

export function useSaveAmenities(locationId: string) {
  return useLotMutation(locationId, 'features', (body: string[]) =>
    unwrap(api.PUT('/api/listings/{locationId}/amenities', { ...path(locationId), body })),
  )
}

export function useSaveVehicleTypes(locationId: string) {
  return useLotMutation(locationId, 'features', (body: VehicleType[]) =>
    unwrap(api.PUT('/api/listings/{locationId}/vehicle-types', { ...path(locationId), body })),
  )
}

const PHOTO_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024

/** The bucket path of a new photo: `<lotId>/<random>.<ext>`, the shape the API and the bucket policy accept. */
export function photoPath(
  locationId: string,
  file: File,
  id: string = crypto.randomUUID(),
): string {
  const extension = PHOTO_TYPES[file.type]
  if (!extension) throw new ApiError(400, 'photo_type')
  return `${locationId}/${id}.${extension}`
}

/**
 * Uploads the file straight to the public parking-photos bucket with the owner's own token
 * (the bucket policy only lets the lot's owner write under `<lotId>/`), then registers it in the API.
 */
export function useUploadPhoto(locationId: string) {
  return useLotMutation(locationId, 'photos', async (file: File) => {
    if (file.size > MAX_PHOTO_BYTES) throw new ApiError(400, 'photo_size')
    const storagePath = photoPath(locationId, file)
    const token = await getAccessToken()
    let response: Response
    try {
      response = await fetch(
        `${SUPABASE_URL.replace(/\/$/, '')}/storage/v1/object/parking-photos/${storagePath}`,
        {
          method: 'POST',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${token ?? SUPABASE_ANON_KEY}`,
            'Content-Type': file.type,
          },
          body: file,
        },
      )
    } catch {
      throw new ApiError(0, 'network')
    }
    if (!response.ok) throw new ApiError(response.status, 'photo_upload')
    return unwrap(
      api.POST('/api/listings/{locationId}/photos', { ...path(locationId), body: { storagePath } }),
    )
  })
}

export function useSetPrimaryPhoto(locationId: string) {
  return useLotMutation(locationId, 'photos', (photoId: string) =>
    unwrap(
      api.PUT('/api/listings/{locationId}/photos/{photoId}/primary', {
        params: { path: { locationId, photoId } },
      }),
    ),
  )
}

export function useDeletePhoto(locationId: string) {
  return useLotMutation(locationId, 'photos', (photoId: string) =>
    unwrap(
      api.DELETE('/api/listings/{locationId}/photos/{photoId}', {
        params: { path: { locationId, photoId } },
      }),
    ),
  )
}

const DOCUMENT_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
}
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024
export const MAX_DOCUMENTS = 5

/** The signed-in user's id (the token's `sub`), which the documents bucket uses as the folder. */
export function userIdFromToken(token: string): string {
  try {
    const payload = (token.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/')
    const sub = (JSON.parse(atob(payload)) as { sub?: unknown }).sub
    if (typeof sub === 'string' && sub) return sub
  } catch {
    // fall through
  }
  throw new ApiError(401, 'unauthorized')
}

/** Where a verification document is stored: `<userId>/<random>.<ext>` (the bucket policy needs the user folder). */
export function documentPath(userId: string, file: File, id: string = crypto.randomUUID()): string {
  const extension = DOCUMENT_TYPES[file.type]
  if (!extension) throw new ApiError(400, 'document_type')
  return `${userId}/${id}.${extension}`
}

/**
 * Uploads a verification document (ownership deed, business licence…) to the private
 * verification-documents bucket with the owner's own token and returns its path. Only the owner and
 * the admins can read it; the path is sent with the submit request.
 */
export function useUploadDocument() {
  return useMutation({
    mutationFn: async (file: File) => {
      if (file.size > MAX_DOCUMENT_BYTES) throw new ApiError(400, 'document_size')
      const token = await getAccessToken()
      if (!token) throw new ApiError(401, 'unauthorized')
      const storagePath = documentPath(userIdFromToken(token), file)
      let response: Response
      try {
        response = await fetch(
          `${SUPABASE_URL.replace(/\/$/, '')}/storage/v1/object/verification-documents/${storagePath}`,
          {
            method: 'POST',
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${token}`,
              'Content-Type': file.type,
            },
            body: file,
          },
        )
      } catch {
        throw new ApiError(0, 'network')
      }
      if (!response.ok) throw new ApiError(response.status, 'document_upload')
      return storagePath
    },
  })
}

/** Sends a draft (or rejected) lot to the admins: Draft → PendingReview (POST /submit). */
export function useSubmitForReview(locationId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (documentPaths: string[]) =>
      unwrap(
        api.POST('/api/listings/{locationId}/submit', {
          ...path(locationId),
          body: { documentPaths },
        }),
      ),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: lotKeys.lot(locationId) }),
        client.invalidateQueries({ queryKey: lotKeys.part(locationId, 'review') }),
        client.invalidateQueries({ queryKey: lotKeys.mine }),
      ])
    },
  })
}

/** The request body for PUT /api/listings/{id}: the saved lot with the edited fields on top. */
export function toLotRequest(lot: Lot, changes: Partial<LotRequest>): LotRequest {
  return {
    name: lot.name,
    description: lot.description,
    addressLine: lot.addressLine,
    neighbourhood: lot.neighbourhood,
    city: lot.city,
    postalCode: lot.postalCode,
    latitude: lot.latitude,
    longitude: lot.longitude,
    parkingType: lot.parkingType,
    inventoryMode: lot.inventoryMode,
    totalCapacity: lot.totalCapacity,
    arrivalInstructions: lot.arrivalInstructions,
    accessInstructions: lot.accessInstructions,
    contactPhone: lot.contactPhone,
    ...changes,
  }
}

/** The rate in force now: the newest one that has started and not ended. */
export function currentRate(rates: Rate[], now = new Date()): Rate | undefined {
  return rates
    .filter(
      (rate) =>
        (!rate.validFrom || new Date(rate.validFrom) <= now) &&
        (!rate.validTo || new Date(rate.validTo) > now),
    )
    .sort((a, b) => (b.validFrom ?? '').localeCompare(a.validFrom ?? ''))[0]
}
