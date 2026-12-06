import { useMutation } from '@tanstack/react-query'
import { api, ApiError, unwrap } from '@/api/http'
import type { components } from '@/api/generated/schema'

type Schemas = components['schemas']

export type ParkingType = Schemas['ParkingType']
export type ProviderType = Schemas['ProviderType']

export type ListingDraft = {
  providerType: ProviderType
  providerName: string
  contactPhone: string
  name: string
  parkingType: ParkingType
  totalCapacity: number
  addressLine: string
  neighbourhood: string
  latitude: number
  longitude: number
  arrivalInstructions: string
  hourlyRate: number
  dailyRate: number | null
  opensAt: string
  closesAt: string
}

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7]

async function ensureProvider(draft: ListingDraft) {
  try {
    await unwrap(api.GET('/api/providers/me'))
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error
    await unwrap(
      api.POST('/api/providers', {
        body: {
          providerType: draft.providerType,
          displayName: draft.providerName,
          contactPhone: draft.contactPhone,
        },
      }),
    )
  }
}

export function useCreateListing() {
  return useMutation({
    mutationFn: async (draft: ListingDraft) => {
      await ensureProvider(draft)
      const listing = await unwrap(
        api.POST('/api/listings', {
          body: {
            name: draft.name,
            addressLine: draft.addressLine,
            neighbourhood: draft.neighbourhood || null,
            city: 'Prishtinë',
            latitude: draft.latitude,
            longitude: draft.longitude,
            parkingType: draft.parkingType,
            inventoryMode: 'Capacity',
            totalCapacity: draft.totalCapacity,
            arrivalInstructions: draft.arrivalInstructions || null,
            contactPhone: draft.contactPhone,
          },
        }),
      )
      const locationId = listing.id ?? ''
      await unwrap(
        api.POST('/api/listings/{locationId}/rates', {
          params: { path: { locationId } },
          body: { hourlyRate: draft.hourlyRate, dailyRate: draft.dailyRate },
        }),
      )
      await unwrap(
        api.PUT('/api/listings/{locationId}/hours', {
          params: { path: { locationId } },
          body: WEEKDAYS.map((weekday) => ({
            weekday,
            opensAt: draft.opensAt,
            closesAt: draft.closesAt,
          })),
        }),
      )
      return listing
    },
  })
}
