import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/api/http'
import type { components } from '@/api/generated/schema'
import { useSession } from '@/features/auth/session'
import { change, useOptimisticMutation } from '@/lib/optimistic'
import { editList, usePagedList } from '@/lib/paging'

export type AdminUser = components['schemas']['AdminUserResponse']
export type Role = components['schemas']['Role']

export const MANAGED_ROLES: Role[] = ['Admin', 'Provider']

const meKey = ['me', 'roles'] as const
const usersKey = ['admin', 'users'] as const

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
  return usePagedList([...usersKey, query], (paging) =>
    unwrap(
      api.GET('/api/admin/users', { params: { query: { q: query || undefined, ...paging } } }),
    ),
  )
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

function applyChange(user: AdminUser, change: UserChange): AdminUser {
  if ('suspend' in change) return { ...user, status: change.suspend ? 'Suspended' : 'Active' }
  const others = (user.roles ?? []).filter((role) => role !== change.role)
  return { ...user, roles: change.grant ? [...others, change.role] : others }
}

export function useChangeUser() {
  return useOptimisticMutation({
    mutationKey: usersKey,
    mutationFn: (input: UserChange) => unwrap(sendChange(input)),
    changes: (input) => [
      change(
        usersKey,
        editList<AdminUser>((users) =>
          users.map((user) => (user.id === input.userId ? applyChange(user, input) : user)),
        ),
      ),
    ],
    refresh: [usersKey, meKey],
  })
}
