import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/api/http'
import type { components } from '@/api/generated/schema'
import { SUPABASE_URL } from '@/lib/env'

type Schemas = components['schemas']

export type SearchHit = Schemas['SearchHit'] & { locationId: string }
export type Photo = Schemas['PhotoResponse']
export type PinStatus = 'avail' | 'few' | 'full'

export const CITY_CENTER: [number, number] = [42.6629, 21.1655]
const CITY_RADIUS_METERS = 20000
const CITY_LIMIT = 200
const FEW_SPOTS = 5

export type Window = { from?: string; to?: string }

export function useCitySearch({ from, to }: Window = {}) {
  return useQuery({
    queryKey: ['search', from ?? null, to ?? null],
    queryFn: async () =>
      (await unwrap(
        api.GET('/api/search', {
          params: {
            query: {
              Lat: CITY_CENTER[0],
              Lng: CITY_CENTER[1],
              Radius: CITY_RADIUS_METERS,
              Limit: CITY_LIMIT,
              From: from,
              To: to,
            },
          },
        }),
      )) as SearchHit[],
  })
}

export function usePhotos(locationId: string) {
  return useQuery({
    queryKey: ['photos', locationId],
    queryFn: () =>
      unwrap(api.GET('/api/listings/{locationId}/photos', { params: { path: { locationId } } })),
  })
}

export function useAvailability(locationId: string, from: string, to: string) {
  return useQuery({
    queryKey: ['availability', locationId, from, to],
    queryFn: () =>
      unwrap(
        api.GET('/api/listings/{locationId}/availability', {
          params: { path: { locationId }, query: { from, to } },
        }),
      ),
  })
}

export function pinStatus(hit: SearchHit): PinStatus {
  if (hit.freeCapacity === 0) return 'full'
  if (hit.freeCapacity != null && hit.freeCapacity <= FEW_SPOTS) return 'few'
  return 'avail'
}

export function photoUrl(photo: Photo): string | null {
  return SUPABASE_URL && photo.storagePath
    ? `${SUPABASE_URL}/storage/v1/object/public/parking-photos/${photo.storagePath}`
    : null
}

export function neighbourhoods(hits: SearchHit[]) {
  const groups = new Map<string, SearchHit[]>()
  for (const hit of hits) {
    if (!hit.neighbourhood) continue
    groups.set(hit.neighbourhood, [...(groups.get(hit.neighbourhood) ?? []), hit])
  }
  return [...groups.entries()]
    .map(([name, lots]) => ({
      name,
      lots,
      free: lots.reduce((sum, lot) => sum + (lot.freeCapacity ?? 0), 0),
      cheapest: lots
        .filter((lot) => lot.hourlyRate != null)
        .sort((x, y) => (x.hourlyRate ?? 0) - (y.hourlyRate ?? 0))[0],
    }))
    .sort((a, b) => b.lots.length - a.lots.length)
}
