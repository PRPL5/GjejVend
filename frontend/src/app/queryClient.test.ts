import { afterEach, expect, test } from 'vitest'
import { ApiError } from '@/api/http'
import { useSession } from '@/features/auth/session'
import { queryClient, shouldRetry } from './queryClient'

const session = { accessToken: 't', refreshToken: 'r', expiresAt: 4_102_444_800, email: 'a@b.test' }

afterEach(() => useSession.getState().setSession(null))

test('a refused request is not retried, a failed one is', () => {
  expect(shouldRetry(0, new ApiError(404, 'Not found'))).toBe(false)
  expect(shouldRetry(0, new ApiError(403, 'Forbidden'))).toBe(false)
  expect(shouldRetry(0, new ApiError(0, 'network'))).toBe(true)
  expect(shouldRetry(0, new ApiError(503, 'Down'))).toBe(true)
  expect(shouldRetry(3, new ApiError(503, 'Down'))).toBe(false)
})

test('signing out forgets the private data of that user', () => {
  useSession.getState().setSession(session)
  queryClient.setQueryData(['bookings'], [{ id: 'b1' }])
  localStorage.setItem('gjejvend:ticket:b1', '{}')
  localStorage.setItem('gjejvend.lang', 'en')

  useSession.getState().setSession(null)

  expect(queryClient.getQueryData(['bookings'])).toBeUndefined()
  expect(localStorage.getItem('gjejvend:ticket:b1')).toBeNull()
  expect(localStorage.getItem('gjejvend.lang')).toBe('en')
})

test('refreshing the same user keeps the saved data', () => {
  useSession.getState().setSession(session)
  queryClient.setQueryData(['bookings'], [{ id: 'b1' }])

  useSession.getState().setSession({ ...session, accessToken: 'newer' })

  expect(queryClient.getQueryData(['bookings'])).toEqual([{ id: 'b1' }])
})
