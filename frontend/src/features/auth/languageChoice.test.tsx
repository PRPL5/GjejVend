import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import i18n, { LANGUAGE_KEY } from '@/i18n'
import { saveSignInLanguage } from '@/features/profile/profileApi'
import { json, mockApi, renderWithProviders, route } from '@/test-utils'
import { SignInPage } from './SignInPage'

afterEach(async () => {
  vi.unstubAllGlobals()
  await i18n.changeLanguage('sq')
})

const profile = {
  id: 'u1',
  firstName: 'Arta',
  lastName: null,
  email: 'arta@example.test',
  phone: null,
  avatarPath: null,
  preferredLanguage: 'Sq',
  notifyEmail: true,
  notifyPush: false,
  notifyBooking: true,
  notifyMarketing: false,
}

test('the sign-in page switches to English and remembers it', async () => {
  renderWithProviders(<SignInPage />)
  expect(screen.getByRole('heading', { name: 'Hyr' })).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'English' }))

  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
  expect(localStorage.getItem(LANGUAGE_KEY)).toBe('en')
  expect(document.documentElement.lang).toBe('en')
})

test('the language chosen at sign-in is saved to the profile', async () => {
  const calls = mockApi((request) => {
    if (route(request, 'GET', '/me/profile')) return json(profile)
    if (route(request, 'PUT', '/me/profile')) return json({ ...profile, preferredLanguage: 'En' })
    return undefined
  })

  const saved = await saveSignInLanguage('en')

  expect(saved?.preferredLanguage).toBe('En')
  const put = calls.find((call) => call.method === 'PUT')!
  expect(await put.json()).toEqual({
    firstName: 'Arta',
    lastName: null,
    phone: null,
    avatarPath: null,
    preferredLanguage: 'En',
    notifyEmail: true,
    notifyPush: false,
    notifyBooking: true,
    notifyMarketing: false,
  })
})

test('nothing is written when the profile already has that language', async () => {
  const calls = mockApi((request) =>
    route(request, 'GET', '/me/profile') ? json(profile) : undefined,
  )

  const saved = await saveSignInLanguage('sq')

  expect(saved?.preferredLanguage).toBe('Sq')
  expect(calls.some((call) => call.method === 'PUT')).toBe(false)
})

test('a failing profile call does not block signing in', async () => {
  mockApi(() => json({ title: 'down' }, 503))
  expect(await saveSignInLanguage('en')).toBeNull()
})

test('a deleted account cannot sign in', async () => {
  mockApi((request) =>
    route(request, 'GET', '/me/profile')
      ? json({ status: 401, title: 'This account has been deleted.', code: 'account_deleted' }, 401)
      : undefined,
  )

  await expect(saveSignInLanguage('sq')).rejects.toMatchObject({ code: 'account_deleted' })
})
