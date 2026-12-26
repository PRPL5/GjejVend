import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError, unwrap } from '@/api/http'
import type { components } from '@/api/generated/schema'
import { getAccessToken } from '@/lib/auth'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env'
import { compressImage } from '@/lib/image'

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

export function useDeleteLot(locationId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () =>
      unwrap(api.DELETE('/api/listings/{id}', { params: { path: { id: locationId } } })),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: lotKeys.mine }),
        client.invalidateQueries({ queryKey: ['search'] }),
      ])
    },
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

export function usePublicLot(id: string) {
  return useQuery({
    queryKey: ['public-lot', id],
    queryFn: () => unwrap(api.GET('/api/listings/{id}/public', { params: { path: { id } } })),
  })
}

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
export const MAX_PHOTO_BYTES = 20 * 1024 * 1024

export function photoPath(
  locationId: string,
  file: File,
  id: string = crypto.randomUUID(),
): string {
  const extension = PHOTO_TYPES[file.type]
  if (!extension) throw new ApiError(400, 'photo_type')
  return `${locationId}/${id}.${extension}`
}

export function useUploadPhoto(locationId: string) {
  return useLotMutation(locationId, 'photos', async (file: File) => {
    if (file.size > MAX_PHOTO_BYTES) throw new ApiError(400, 'photo_size')
    const photo = await compressImage(file).catch(() => {
      throw new ApiError(400, 'photo_type')
    })
    const storagePath = photoPath(locationId, photo)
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
            'Content-Type': photo.type,
          },
          body: photo,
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

export function userIdFromToken(token: string): string {
  try {
    const payload = (token.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/')
    const sub = (JSON.parse(atob(payload)) as { sub?: unknown }).sub
    if (typeof sub === 'string' && sub) return sub
  } catch {
    throw new ApiError(401, 'unauthorized')
  }
  throw new ApiError(401, 'unauthorized')
}

export function documentPath(userId: string, file: File, id: string = crypto.randomUUID()): string {
  const extension = DOCUMENT_TYPES[file.type]
  if (!extension) throw new ApiError(400, 'document_type')
  return `${userId}/${id}.${extension}`
}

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

export function currentRate(rates: Rate[], now = new Date()): Rate | undefined {
  return rates
    .filter(
      (rate) =>
        (!rate.validFrom || new Date(rate.validFrom) <= now) &&
        (!rate.validTo || new Date(rate.validTo) > now),
    )
    .sort((a, b) => (b.validFrom ?? '').localeCompare(a.validFrom ?? ''))[0]
}
