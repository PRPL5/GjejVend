import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { json, renderWithProviders, route } from '@/test-utils'
import { ForgotPasswordPage } from './ForgotPasswordPage'
import { ResetPasswordPage } from './ResetPasswordPage'
import { useSession } from './session'
import { SignInPage } from './SignInPage'

vi.mock('@/lib/env', async (original) => ({
  ...(await original<typeof import('@/lib/env')>()),
  SUPABASE_URL: 'https://sb.test',
  SUPABASE_ANON_KEY: 'anon',
}))

function mockAuth(handler: (request: Request) => Response | undefined) {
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

const Hash = () => <p data-testid="hash">{useLocation().hash}</p>

function renderAuth(path: string) {
  return renderWithProviders(
    <>
      <Routes>
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Routes>
      <Hash />
    </>,
    path,
  )
}

async function askForLink() {
  await userEvent.click(screen.getByRole('link', { name: 'Ke harruar fjalëkalimin?' }))
  await userEvent.type(screen.getByLabelText('Email'), ' Arta@Gmail.com ')
  await userEvent.click(screen.getByRole('button', { name: 'Dërgo lidhjen' }))
}

async function choosePassword(password = 'fjalekalim-i-ri') {
  await userEvent.type(screen.getByLabelText('Fjalëkalimi i ri'), password)
  await userEvent.click(screen.getByRole('button', { name: 'Ruaj fjalëkalimin' }))
}

test('a driver asks for a link that comes back to the reset page', async () => {
  const calls = mockAuth((request) =>
    route(request, 'POST', '/auth/v1/recover') ? json({}) : undefined,
  )
  renderAuth('/sign-in')

  await askForLink()

  expect(await screen.findByText(/Nëse arta@gmail.com ka llogari/)).toBeInTheDocument()
  const url = new URL(calls[0]!.url)
  expect(url.searchParams.get('redirect_to')).toBe(`${window.location.origin}/reset-password`)
  expect(await calls[0]!.json()).toEqual({ email: 'arta@gmail.com' })
})

test('asking too often says to wait', async () => {
  mockAuth(() => json({ code: 429, msg: 'Too many requests' }, 429))
  renderAuth('/sign-in')

  await askForLink()

  expect(await screen.findByRole('alert')).toHaveTextContent('Prit pak')
})

test('the link sets a new password, leaves the address bar and returns to sign-in', async () => {
  const calls = mockAuth((request) =>
    route(request, 'PUT', '/auth/v1/user') ? json({ id: 'u1' }) : undefined,
  )
  renderAuth('/reset-password#access_token=recovery&refresh_token=r&type=recovery')

  expect(screen.getByTestId('hash')).toBeEmptyDOMElement()
  await choosePassword()

  expect(
    await screen.findByText('Fjalëkalimi u ndryshua. Hyr me fjalëkalimin e ri.'),
  ).toBeInTheDocument()
  expect(calls[0]!.headers.get('authorization')).toBe('Bearer recovery')
  expect(await calls[0]!.json()).toEqual({ password: 'fjalekalim-i-ri' })
  expect(useSession.getState().session).toBeNull()
})

test.each([
  '/reset-password',
  '/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid',
])('%s without a valid link offers a new one', (path) => {
  renderAuth(path)

  expect(screen.getByText(/Kjo lidhje nuk vlen më/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Kërko një lidhje të re' })).toHaveAttribute(
    'href',
    '/forgot-password',
  )
})

test('a link that expires while the page is open offers a new one', async () => {
  mockAuth(() => json({ code: 403, error_code: 'bad_jwt', msg: 'token is expired' }, 403))
  renderAuth('/reset-password#access_token=old&type=recovery')

  await choosePassword()

  expect(await screen.findByText(/Kjo lidhje nuk vlen më/)).toBeInTheDocument()
})

test.each([
  ['same_password', 'Zgjidh një fjalëkalim tjetër nga ai i vjetri.'],
  ['weak_password', 'Fjalëkalimi është shumë i dobët. Provo një më të gjatë.'],
])('%s explains what to change', async (error_code, message) => {
  mockAuth(() => json({ code: 422, error_code, msg: 'No' }, 422))
  renderAuth('/reset-password#access_token=recovery&type=recovery')

  await choosePassword()

  expect(await screen.findByRole('alert')).toHaveTextContent(message)
})

test('a suspended account is told so at sign-in', async () => {
  mockAuth((request) => {
    if (route(request, 'POST', '/auth/v1/token'))
      return json({ access_token: 'a', refresh_token: 'r', expires_in: 3600 })
    if (route(request, 'GET', '/me/profile'))
      return json({ code: 'account_suspended', title: 'Suspended' }, 401)
    return undefined
  })
  renderAuth('/sign-in')

  await userEvent.type(screen.getByLabelText('Email'), 'arta@gmail.com')
  await userEvent.type(screen.getByLabelText('Fjalëkalimi'), 'shume-sekret')
  await userEvent.click(screen.getByRole('button', { name: 'Hyr' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Kjo llogari është pezulluar.')
  expect(useSession.getState().session).toBeNull()
})
