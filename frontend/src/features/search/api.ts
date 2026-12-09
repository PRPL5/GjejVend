import { keepPreviousData, useQuery } from '@tanstack/react-query'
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
export type VehicleType = Schemas['VehicleType']
/** The map filters the API applies: time window, vehicle type and highest hourly price. */
export type SearchFilters = Window & { vehicleType?: VehicleType; maxPrice?: number }
/** The visible part of the map, in degrees. */
export type Bounds = { minLat: number; minLng: number; maxLat: number; maxLng: number }

export function useCitySearch({ from, to }: Window = {}) {
  return useMapSearch({ from, to })
}

/**
 * Car parks for the map (M1 geo search): the whole city until the driver moves the map, then only
 * the visible area (GET /api/search/area). The previous pins stay while the new area loads.
 */
export function useMapSearch(filters: SearchFilters, bounds?: Bounds) {
  const { from, to, vehicleType, maxPrice } = filters
  const shared = {
    From: from,
    To: to,
    VehicleType: vehicleType,
    MaxPrice: maxPrice,
    Limit: CITY_LIMIT,
  }
  return useQuery({
    queryKey: [
      'search',
      from ?? null,
      to ?? null,
      vehicleType ?? null,
      maxPrice ?? null,
      bounds ?? null,
    ],
    queryFn: async () =>
      (await unwrap(
        bounds
          ? api.GET('/api/search/area', {
              params: {
                query: {
                  MinLat: bounds.minLat,
                  MinLng: bounds.minLng,
                  MaxLat: bounds.maxLat,
                  MaxLng: bounds.maxLng,
                  ...shared,
                },
              },
            })
          : api.GET('/api/search', {
              params: {
                query: {
                  Lat: CITY_CENTER[0],
                  Lng: CITY_CENTER[1],
                  Radius: CITY_RADIUS_METERS,
                  ...shared,
                },
              },
            }),
      )) as SearchHit[],
    placeholderData: keepPreviousData,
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

/**
 * The API searches the circle around the box and refuses one wider than 20 km, so for a box that
 * large the map falls back to the city search.
 */
export function searchableArea(bounds: Bounds | undefined): Bounds | undefined {
  if (!bounds) return undefined
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const lat = (bounds.minLat + bounds.maxLat) / 2
  const lng = (bounds.minLng + bounds.maxLng) / 2
  const dLat = toRad(bounds.maxLat - lat)
  const dLng = toRad(bounds.maxLng - lng)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat)) * Math.cos(toRad(bounds.maxLat)) * Math.sin(dLng / 2) ** 2
  const meters = 2 * 6_371_000 * Math.asin(Math.sqrt(a))
  return meters < CITY_RADIUS_METERS - 500 ? bounds : undefined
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
