import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import i18n from '@/i18n'
import { api, ApiError, unwrap } from '@/api/http'
import type { components } from '@/api/generated/schema'
import { getAccessToken } from '@/lib/auth'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env'
import { signOut, useSession } from '@/features/auth/session'
import { userIdFromToken } from '@/features/listing/lotsApi'
import { change, newId, useOptimisticMutation } from '@/lib/optimistic'
import { editList, usePagedList, type Paged } from '@/lib/paging'

type Schemas = components['schemas']

export type Profile = Schemas['ProfileResponse']
export type ProfileRequest = Schemas['ProfileRequest']
export type Language = Schemas['Language']
export type Vehicle = Schemas['VehicleResponse'] & { id: string }
export type VehicleRequest = Schemas['VehicleRequest']

export const LANGUAGES: Language[] = ['Sq', 'En', 'Sr']

export const profileKeys = {
  profile: ['me', 'profile'] as const,
  vehicles: ['me', 'vehicles'] as const,
}

const AVATAR_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

const storageBase = () => `${SUPABASE_URL.replace(/\/$/, '')}/storage/v1/object`

export const avatarUrl = (path: string) => `${storageBase()}/public/avatars/${path}`

export function useProfile(enabled = true) {
  return useQuery({
    queryKey: profileKeys.profile,
    queryFn: () => unwrap(api.GET('/me/profile')),
    enabled,
  })
}

export function applyLanguage(language: Language | null | undefined) {
  const lng = language?.toLowerCase()
  if (!lng || lng === i18n.language || !i18n.hasResourceBundle(lng, 'translation')) return
  void i18n.changeLanguage(lng)
}

export async function saveSignInLanguage(language: string): Promise<Profile | null> {
  const chosen = LANGUAGES.find((lng) => lng.toLowerCase() === language)
  try {
    const profile = await unwrap(api.GET('/me/profile'))
    if (!chosen || profile.preferredLanguage === chosen) return profile
    return await unwrap(
      api.PUT('/me/profile', {
        body: {
          firstName: profile.firstName,
          lastName: profile.lastName,
          phone: profile.phone,
          avatarPath: profile.avatarPath,
          preferredLanguage: chosen,
          notifyEmail: profile.notifyEmail ?? true,
          notifyPush: profile.notifyPush ?? true,
          notifyBooking: profile.notifyBooking ?? true,
          notifyMarketing: profile.notifyMarketing ?? false,
        },
      }),
    )
  } catch (error) {
    if (blockedAccount(error)) throw error
    return null
  }
}

export function blockedAccount(error: unknown): 'deleted' | 'suspended' | null {
  if (!(error instanceof ApiError)) return null
  if (error.code === 'account_deleted') return 'deleted'
  return error.code === 'account_suspended' ? 'suspended' : null
}

export function useDeleteAccount() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: () => unwrap(api.DELETE('/me')),
    onSuccess: () => {
      navigate('/sign-in', { replace: true })
      signOut()
      queryClient.clear()
    },
  })
}

export function useProfileLanguage() {
  const signedIn = useSession((state) => state.session !== null)
  const profile = useProfile(signedIn)
  const language = profile.data?.preferredLanguage
  useEffect(() => {
    if (signedIn) applyLanguage(language)
  }, [signedIn, language])
}

export function useSaveProfile() {
  return useOptimisticMutation({
    mutationKey: profileKeys.profile,
    mutationFn: (body: ProfileRequest) => unwrap(api.PUT('/me/profile', { body })),
    changes: (body) => [
      change<Profile>(profileKeys.profile, (profile) => ({ ...profile, ...body })),
    ],
    refresh: [profileKeys.profile],
    meta: { success: 'profile:saved' },
  })
}

export function useUploadAvatar() {
  return useMutation({
    mutationFn: async (file: File) => {
      const extension = AVATAR_TYPES[file.type]
      if (!extension) throw new ApiError(400, 'avatar_type')
      if (file.size > 2 * 1024 * 1024) throw new ApiError(400, 'avatar_size')
      const token = await getAccessToken()
      if (!token) throw new ApiError(401, 'unauthorized')
      const path = `${userIdFromToken(token)}/${crypto.randomUUID()}.${extension}`
      let response: Response
      try {
        response = await fetch(`${storageBase()}/avatars/${path}`, {
          method: 'POST',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${token}`,
            'Content-Type': file.type,
          },
          body: file,
        })
      } catch {
        throw new ApiError(0, 'network')
      }
      if (!response.ok) throw new ApiError(response.status, 'avatar_upload')
      return path
    },
  })
}

export function useVehicles() {
  return usePagedList(
    profileKeys.vehicles,
    (paging) =>
      unwrap(api.GET('/me/vehicles', { params: { query: paging } })) as Promise<Paged<Vehicle>>,
  )
}

function useVehicleMutation<T>(
  mutationFn: (input: T) => Promise<unknown>,
  edit: (vehicles: Vehicle[], input: T) => Vehicle[],
) {
  return useOptimisticMutation({
    mutationKey: profileKeys.vehicles,
    mutationFn,
    changes: (input) => [
      change(
        profileKeys.vehicles,
        editList<Vehicle>((vehicles) => edit(vehicles, input)),
      ),
    ],
    refresh: [profileKeys.vehicles],
  })
}

const withDefault = (vehicles: Vehicle[], id: string | undefined) =>
  vehicles
    .map((vehicle) => ({ ...vehicle, isDefault: vehicle.id === id }))
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))

export function useAddVehicle() {
  return useVehicleMutation(
    (body: VehicleRequest) => unwrap(api.POST('/me/vehicles', { body })),
    (vehicles, body) => {
      const vehicle = {
        ...body,
        id: newId(),
        plate: body.plate?.trim().toUpperCase(),
        isDefault: false,
      } as Vehicle
      const all = [...vehicles, vehicle]
      return body.isDefault || vehicles.length === 0 ? withDefault(all, vehicle.id) : all
    },
  )
}

export function useUpdateVehicle() {
  return useVehicleMutation(
    ({ id, body }: { id: string; body: VehicleRequest }) =>
      unwrap(api.PUT('/me/vehicles/{vehicleId}', { params: { path: { vehicleId: id } }, body })),
    (vehicles, { id, body }) => {
      const all = vehicles.map((vehicle) =>
        vehicle.id === id
          ? ({ ...vehicle, ...body, isDefault: vehicle.isDefault } as Vehicle)
          : vehicle,
      )
      return body.isDefault ? withDefault(all, id) : all
    },
  )
}

export function useDeleteVehicle() {
  return useVehicleMutation(
    (id: string) =>
      unwrap(api.DELETE('/me/vehicles/{vehicleId}', { params: { path: { vehicleId: id } } })),
    (vehicles, id) => {
      const left = vehicles.filter((vehicle) => vehicle.id !== id)
      return left.some((vehicle) => vehicle.isDefault) ? left : withDefault(left, left[0]?.id)
    },
  )
}
