import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { json, mockApi, paged, renderWithProviders, route } from '@/test-utils'
import { useSession } from '@/features/auth/session'
import i18n from '@/i18n'
import { ProfilePage } from './ProfilePage'
import { useProfileLanguage } from './profileApi'

afterEach(async () => {
  vi.unstubAllGlobals()
  useSession.setState({ session: null })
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
  notifyPush: true,
  notifyBooking: true,
  notifyMarketing: false,
}

const car = { id: 'v1', plate: '01-234-AB', vehicleType: 'Car', label: null, isDefault: true }
const van = { id: 'v2', plate: '02-567-KS', vehicleType: 'Van', label: 'Puna', isDefault: false }

function profileApi(vehicles: unknown[], extra?: (request: Request) => Response | undefined) {
  return mockApi((request) => {
    const handled = extra?.(request)
    if (handled) return handled
    if (route(request, 'GET', '/me/profile')) return json(profile)
    if (route(request, 'GET', '/me/vehicles')) return json(paged(vehicles))
    return undefined
  })
}

const vehiclesCard = async () =>
  (await screen.findByRole('heading', { name: 'Automjetet e mia' })).closest('section')!

test('shows the profile and marks the default plate', async () => {
  profileApi([car, van])
  renderWithProviders(<ProfilePage />)

  expect(await screen.findByLabelText('Emri')).toHaveValue('Arta')
  expect(screen.getByLabelText('Email-i')).toBeDisabled()
  const card = await vehiclesCard()
  expect(await within(card).findByText('01-234-AB')).toBeInTheDocument()
  expect(within(card).getByText('Kryesore')).toBeInTheDocument()
  expect(within(card).getByText('Furgon · Puna')).toBeInTheDocument()
  expect(within(card).getAllByRole('button', { name: /Bëje kryesore/ })).toHaveLength(1)
})

test('saves name, language and notifications', async () => {
  const calls = profileApi([], (request) =>
    route(request, 'PUT', '/me/profile') ? json({ ...profile, lastName: 'Krasniqi' }) : undefined,
  )
  renderWithProviders(<ProfilePage />)

  await userEvent.type(await screen.findByLabelText('Mbiemri'), 'Krasniqi')
  await userEvent.click(screen.getByLabelText('Oferta dhe lajme'))
  await userEvent.click(screen.getByRole('button', { name: 'Ruaj profilin' }))

  expect(await screen.findByText('Profili u ruajt.')).toBeInTheDocument()
  const put = calls.find((call) => call.method === 'PUT')!
  expect(await put.json()).toMatchObject({
    firstName: 'Arta',
    lastName: 'Krasniqi',
    preferredLanguage: 'Sq',
    notifyMarketing: true,
  })
})

test('adds a plate as the default', async () => {
  const vehicles = [car]
  const calls = profileApi(vehicles, (request) => {
    if (!route(request, 'POST', '/me/vehicles')) return undefined
    vehicles.push({ ...car, id: 'v2', plate: '02-567-KS' })
    return json({ ...van, isDefault: true }, 201)
  })
  renderWithProviders(<ProfilePage />)
  const card = await vehiclesCard()

  await userEvent.type(within(card).getByLabelText('Targa'), '02-567-KS')
  await userEvent.selectOptions(within(card).getByLabelText('Lloji'), 'Van')
  await userEvent.click(within(card).getByLabelText('Bëje targën kryesore'))
  await userEvent.click(within(card).getByRole('button', { name: 'Shto' }))

  expect(await within(card).findByText('02-567-KS')).toBeInTheDocument()
  expect(within(card).getByLabelText('Targa')).toHaveValue('')
  const post = await vi.waitFor(() => {
    const found = calls.find((call) => call.method === 'POST')
    if (!found) throw new Error('no POST yet')
    return found
  })
  expect(await post.json()).toEqual({
    plate: '02-567-KS',
    vehicleType: 'Van',
    label: null,
    isDefault: true,
  })
})

test('explains a plate that is already saved', async () => {
  profileApi([car], (request) =>
    route(request, 'POST', '/me/vehicles')
      ? json({ title: 'taken', code: 'vehicle_plate_taken' }, 409)
      : undefined,
  )
  renderWithProviders(<ProfilePage />)
  const card = await vehiclesCard()

  await userEvent.type(within(card).getByLabelText('Targa'), '01-234-AB')
  await userEvent.click(within(card).getByRole('button', { name: 'Shto' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Këtë targë e ke ruajtur tashmë.')
  expect(within(card).getAllByText('01-234-AB')).toHaveLength(1)
  expect(within(card).getByLabelText('Targa')).toHaveValue('01-234-AB')
})

test('makes another plate the default and deletes one', async () => {
  const calls = profileApi([car, van], (request) => {
    if (route(request, 'PUT', '/me/vehicles/v2')) return json({ ...van, isDefault: true })
    if (route(request, 'DELETE', '/me/vehicles/v1')) return json(null, 204)
    return undefined
  })
  renderWithProviders(<ProfilePage />)
  const card = await vehiclesCard()

  await userEvent.click(await within(card).findByRole('button', { name: /Bëje kryesore/ }))
  await userEvent.click(within(card).getByRole('button', { name: 'Fshi 01-234-AB' }))

  await vi.waitFor(() => expect(calls.some((call) => call.method === 'DELETE')).toBe(true))
  const put = calls.find((call) => call.method === 'PUT')!
  expect(await put.json()).toEqual({
    plate: '02-567-KS',
    vehicleType: 'Van',
    label: 'Puna',
    isDefault: true,
  })
})

function renderLanguageHook() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return renderHook(() => useProfileLanguage(), { wrapper })
}

const signIn = () =>
  useSession.setState({
    session: {
      accessToken: 'token',
      refreshToken: 'r',
      expiresAt: 4_102_444_800,
      email: 'a@b.test',
    },
  })

test('a signed-in user gets the language saved in the profile after reload', async () => {
  signIn()
  mockApi((request) =>
    route(request, 'GET', '/me/profile')
      ? json({ ...profile, preferredLanguage: 'En' })
      : undefined,
  )
  renderLanguageHook()

  await waitFor(() => expect(i18n.language).toBe('en'))
  expect(document.documentElement.lang).toBe('en')
})

test('a language without translations keeps the current one', async () => {
  signIn()
  mockApi((request) =>
    route(request, 'GET', '/me/profile')
      ? json({ ...profile, preferredLanguage: 'Sr' })
      : undefined,
  )
  renderLanguageHook()

  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(i18n.language).toBe('sq')
})

test('a signed-out visitor does not ask for a profile', async () => {
  const calls = mockApi(() => undefined)
  renderLanguageHook()

  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(calls).toHaveLength(0)
})

test('deleting the account asks first, then signs out', async () => {
  useSession.setState({
    session: {
      accessToken: 'token',
      refreshToken: 'refresh',
      expiresAt: 9999999999,
      email: 'arta@example.test',
    },
  })
  const calls = profileApi([], (request) =>
    route(request, 'DELETE', '/me') ? json(null, 204) : undefined,
  )
  renderWithProviders(<ProfilePage />)

  await userEvent.click(await screen.findByRole('button', { name: 'Fshi llogarinë' }))
  expect(calls.some((call) => call.method === 'DELETE')).toBe(false)
  await userEvent.click(screen.getByRole('button', { name: 'Po, fshije llogarinë' }))

  await waitFor(() => expect(useSession.getState().session).toBeNull())
  expect(calls.filter((call) => call.method === 'DELETE')).toHaveLength(1)
})

test('explains why the account cannot be deleted yet', async () => {
  profileApi([], (request) =>
    route(request, 'DELETE', '/me')
      ? json({ status: 409, title: 'Conflict', code: 'account_has_open_bookings' }, 409)
      : undefined,
  )
  renderWithProviders(<ProfilePage />)

  await userEvent.click(await screen.findByRole('button', { name: 'Fshi llogarinë' }))
  await userEvent.click(screen.getByRole('button', { name: 'Po, fshije llogarinë' }))

  expect(
    await screen.findByText('Anulo ose përfundo rezervimet aktuale para se ta fshish llogarinë.'),
  ).toBeInTheDocument()
})
