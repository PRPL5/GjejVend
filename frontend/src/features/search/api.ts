import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/api/http'
import type { components } from '@/api/generated/schema'
import { SUPABASE_URL } from '@/lib/env'
import { MAX_PAGE_SIZE } from '@/lib/paging'

type Schemas = components['schemas']

export type SearchHit = Schemas['SearchHit'] & { locationId: string }
export type Photo = Schemas['PhotoResponse']
export type PinStatus = 'avail' | 'few' | 'full'

export type Point = [number, number]

export const CITY_CENTER: Point = [42.6629, 21.1655]
const CITY_RADIUS_METERS = 20000
const FEW_SPOTS = 5
const RIGHT_NOW_MS = 60_000

export type Window = { from?: string; to?: string }
export type VehicleType = Schemas['VehicleType']
export type SearchFilters = Window & { vehicleType?: VehicleType; maxPrice?: number }
export type Bounds = { minLat: number; minLng: number; maxLat: number; maxLng: number }

function searchWindow({ from, to }: Window) {
  if (from && to) return { From: from, To: to }
  const now = Date.now()
  return { From: new Date(now).toISOString(), To: new Date(now + RIGHT_NOW_MS).toISOString() }
}

export function useCitySearch({ from, to }: Window = {}) {
  return useMapSearch({ from, to })
}

export function useMapSearch(filters: SearchFilters, bounds?: Bounds) {
  const { from, to, vehicleType, maxPrice } = filters
  const shared = {
    VehicleType: vehicleType,
    MaxPrice: maxPrice,
    PageSize: MAX_PAGE_SIZE,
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
    queryFn: async () => {
      const page = await unwrap(
        bounds
          ? api.GET('/api/search/area', {
              params: {
                query: {
                  MinLat: bounds.minLat,
                  MinLng: bounds.minLng,
                  MaxLat: bounds.maxLat,
                  MaxLng: bounds.maxLng,
                  ...searchWindow(filters),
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
                  ...searchWindow(filters),
                  ...shared,
                },
              },
            }),
      )
      return (page.items ?? []) as SearchHit[]
    },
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

function metersBetween([lat1, lng1]: Point, [lat2, lng2]: Point): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const a =
    Math.sin(toRad(lat2 - lat1) / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lng2 - lng1) / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.sqrt(a))
}

export const metersFrom = (origin: Point, hit: SearchHit) =>
  metersBetween(origin, [hit.latitude ?? 0, hit.longitude ?? 0])

export function searchableArea(bounds: Bounds | undefined): Bounds | undefined {
  if (!bounds) return undefined
  const middle: Point = [(bounds.minLat + bounds.maxLat) / 2, (bounds.minLng + bounds.maxLng) / 2]
  const meters = metersBetween(middle, [bounds.maxLat, bounds.maxLng])
  return meters < CITY_RADIUS_METERS - 500 ? bounds : undefined
}

export const freeSpots = (hit: SearchHit) => (hit.isOpen === false ? 0 : (hit.freeCapacity ?? 0))

export function pinStatus(hit: SearchHit): PinStatus {
  if (hit.isOpen === false || hit.freeCapacity === 0) return 'full'
  if (hit.freeCapacity != null && hit.freeCapacity <= FEW_SPOTS) return 'few'
  return 'avail'
}

export function photoUrl(photo: Photo): string | null {
  return SUPABASE_URL && photo.storagePath
    ? `${SUPABASE_URL}/storage/v1/object/public/parking-photos/${photo.storagePath}`
    : null
}

export function nearbyNeighbourhoods(hits: SearchHit[], name: string, count = 3) {
  const centre = (lots: SearchHit[]) => ({
    lat: lots.reduce((sum, lot) => sum + (lot.latitude ?? 0), 0) / lots.length,
    lng: lots.reduce((sum, lot) => sum + (lot.longitude ?? 0), 0) / lots.length,
  })
  const hoods = neighbourhoods(hits)
  const current = hoods.find((hood) => hood.name === name)
  if (!current) return []
  const here = centre(current.lots)
  return hoods
    .filter((hood) => hood.name !== name)
    .map((hood) => {
      const there = centre(hood.lots)
      return { ...hood, distance: Math.hypot(there.lat - here.lat, there.lng - here.lng) }
    })
    .sort((a, b) => a.distance - b.distance)
    .slice(0, count)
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
      free: lots.reduce((sum, lot) => sum + freeSpots(lot), 0),
      cheapest: lots
        .filter((lot) => lot.hourlyRate != null)
        .sort((x, y) => (x.hourlyRate ?? 0) - (y.hourlyRate ?? 0))[0],
    }))
    .sort((a, b) => b.lots.length - a.lots.length)
}
