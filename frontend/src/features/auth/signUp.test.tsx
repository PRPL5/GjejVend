import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { json, renderWithProviders, route } from '@/test-utils'
import { useSession } from './session'
import { SignInPage } from './SignInPage'
import { SignUpPage } from './SignUpPage'

vi.mock('@/lib/env', async (original) => ({
  ...(await original<typeof import('@/lib/env')>()),
  SUPABASE_URL: 'https://sb.test',
  SUPABASE_ANON_KEY: 'anon',
}))

function mockApi(handler: (request: Request) => Response | undefined) {
  const calls: Request[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request | string, init?: RequestInit) => {
      const request = new Request(input, init)
      calls.push(request.clone())
      return handler(request) ?? json({ title: 'Not mocked' }, 404)
    }),
  )
  return calls
}

afterEach(() => {
  vi.unstubAllGlobals()
  useSession.setState({ session: null })
})

const session = {
  access_token: 'new-token',
  refresh_token: 'r',
  expires_in: 3600,
  user: { email: 'arta@gmail.com' },
}

async function fillIn(password = 'shume-sekret') {
  await userEvent.type(screen.getByLabelText('Emri'), 'Arta')
  await userEvent.type(screen.getByLabelText('Mbiemri'), 'Krasniqi')
  await userEvent.type(screen.getByLabelText('Email'), ' Arta@Gmail.com ')
  await userEvent.type(screen.getByLabelText('Fjalëkalimi'), password)
  await userEvent.click(screen.getByRole('button', { name: 'Krijo llogarinë' }))
}

test('a new driver signs up from the form and is signed in', async () => {
  const calls = mockApi((request) => {
    if (route(request, 'POST', '/auth/v1/signup')) return json(session)
    if (route(request, 'GET', '/me/profile')) return json({ title: 'Not found' }, 404)
    return undefined
  })
  renderWithProviders(<SignUpPage />, '/sign-up')

  await fillIn()

  await vi.waitFor(() => expect(useSession.getState().session?.accessToken).toBe('new-token'))
  const signup = calls.find((call) => call.url.endsWith('/auth/v1/signup'))!
  expect(signup.headers.get('apikey')).toBe('anon')
  expect(await signup.json()).toEqual({
    email: 'arta@gmail.com',
    password: 'shume-sekret',
    data: { first_name: 'Arta', last_name: 'Krasniqi' },
  })
})

test('an email that already has an account gets a clear message', async () => {
  mockApi((request) =>
    route(request, 'POST', '/auth/v1/signup')
      ? json({ code: 422, error_code: 'user_already_exists', msg: 'User already registered' }, 422)
      : undefined,
  )
  renderWithProviders(<SignUpPage />, '/sign-up')

  await fillIn()

  expect(await screen.findByText('Ky email ka tashmë një llogari. Hyr me të.')).toBeInTheDocument()
  expect(useSession.getState().session).toBeNull()
})

test('when Supabase asks to confirm the email, the page says where it was sent', async () => {
  mockApi((request) =>
    route(request, 'POST', '/auth/v1/signup')
      ? json({ id: 'u1', email: 'arta@gmail.com' })
      : undefined,
  )
  renderWithProviders(<SignUpPage />, '/sign-up')

  await fillIn()

  expect(await screen.findByText(/Të dërguam një email te arta@gmail.com/)).toBeInTheDocument()
  expect(useSession.getState().session).toBeNull()
})

test('the password must be long enough before anything is sent', async () => {
  const calls = mockApi(() => undefined)
  renderWithProviders(<SignUpPage />, '/sign-up')

  await fillIn('short')

  expect(
    await screen.findByText('Fjalëkalimi është shumë i dobët. Provo një më të gjatë.'),
  ).toBeInTheDocument()
  expect(calls).toHaveLength(0)
})

test('the sign-in page links to the new sign-up page', () => {
  renderWithProviders(<SignInPage />, '/sign-in')

  expect(screen.getByRole('link', { name: 'Krijo një' })).toHaveAttribute('href', '/sign-up')
})

test.each([
  ['signing up', <SignUpPage key="up" />, () => fillIn()],
  [
    'signing in',
    <SignInPage key="in" />,
    async () => {
      await userEvent.type(screen.getByLabelText('Email'), 'arta@gmail.com')
      await userEvent.type(screen.getByLabelText('Fjalëkalimi'), 'shume-sekret')
      await userEvent.click(screen.getByRole('button', { name: 'Hyr' }))
    },
  ],
])('%s returns the driver to the page they came from', async (_, page, submit) => {
  mockApi((request) =>
    new URL(request.url).pathname.startsWith('/auth/v1/') ? json(session) : undefined,
  )
  const Where = () => {
    const { pathname, search } = useLocation()
    return <p>{pathname + search}</p>
  }
  renderWithProviders(
    <Routes>
      <Route path="/form" element={page} />
      <Route path="*" element={<Where />} />
    </Routes>,
    { pathname: '/form', state: { from: '/checkout/l1?from=a&to=b' } },
  )

  await submit()

  expect(await screen.findByText('/checkout/l1?from=a&to=b')).toBeInTheDocument()
})
