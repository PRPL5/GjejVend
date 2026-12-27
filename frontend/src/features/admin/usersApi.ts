import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from '@/api/http'
import type { components } from '@/api/generated/schema'
import { useSession } from '@/features/auth/session'

export type AdminUser = components['schemas']['AdminUserResponse']
export type Role = components['schemas']['Role']

export const MANAGED_ROLES: Role[] = ['Admin', 'Provider']

const meKey = ['me', 'roles'] as const

export function useMe() {
  const signedIn = useSession((state) => state.session !== null)
  return useQuery({
    queryKey: meKey,
    queryFn: () => unwrap(api.GET('/me')),
    enabled: signedIn,
  })
}

export function useIsAdmin() {
  return useMe().data?.roles?.includes('Admin') ?? false
}

export function useAdminUsers(query: string) {
  return useQuery({
    queryKey: ['admin', 'users', query],
    queryFn: () =>
      unwrap(api.GET('/api/admin/users', { params: { query: { q: query || undefined } } })),
  })
}

type UserChange = { userId: string } & ({ role: Role; grant: boolean } | { suspend: boolean })

function sendChange(change: UserChange) {
  if ('role' in change) {
    const params = { params: { path: { userId: change.userId, role: change.role } } }
    return change.grant
      ? api.PUT('/api/admin/users/{userId}/roles/{role}', params)
      : api.DELETE('/api/admin/users/{userId}/roles/{role}', params)
  }
  const params = { params: { path: { userId: change.userId } } }
  return change.suspend
    ? api.PUT('/api/admin/users/{userId}/suspension', params)
    : api.DELETE('/api/admin/users/{userId}/suspension', params)
}

export function useChangeUser() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (change: UserChange) => unwrap(sendChange(change)),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['admin', 'users'] })
      void client.invalidateQueries({ queryKey: meKey })
    },
  })
}
