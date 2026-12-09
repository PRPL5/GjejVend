import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { setAccessTokenProvider } from '@/lib/auth'
import { json, mockApi, renderWithProviders, route } from '@/test-utils'
import { SubmitSection } from './edit/SubmitSection'
import { documentPath, userIdFromToken } from './lotsApi'
import { WizardFinish } from './WizardFinish'

vi.mock('@/lib/env', async (original) => ({
  ...(await original<typeof import('@/lib/env')>()),
  SUPABASE_URL: 'https://sb.test',
  SUPABASE_ANON_KEY: 'anon',
}))

const USER = '7d3f0c1e-0000-4000-8000-000000000001'
const base64Url = (value: object) =>
  btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const token = `${base64Url({ alg: 'HS256' })}.${base64Url({ sub: USER })}.signature`

beforeEach(() => setAccessTokenProvider(() => token))
afterEach(() => {
  vi.unstubAllGlobals()
  setAccessTokenProvider(() => null)
})

const deed = () => new File(['%PDF'], 'fleta-pronesise.pdf', { type: 'application/pdf' })

function mockSubmitFlow() {
  return mockApi((request) => {
    const url = new URL(request.url)
    if (
      url.host === 'sb.test' &&
      url.pathname.startsWith('/storage/v1/object/verification-documents/')
    )
      return json({ Key: url.pathname })
    if (route(request, 'POST', '/api/listings/l1/submit'))
      return json({ locationId: 'l1', listingStatus: 'PendingReview', requestStatus: 'Pending' })
    if (route(request, 'GET', '/api/amenities')) return json([])
    if (route(request, 'GET', '/api/listings/l1/features'))
      return json({ amenities: [], vehicleTypes: [] })
    if (route(request, 'GET', '/api/listings/l1/photos')) return json([])
    return undefined
  })
}

test('the user id comes from the token and documents go in that folder', () => {
  expect(userIdFromToken(token)).toBe(USER)
  expect(() => userIdFromToken('not-a-token')).toThrow()
  expect(documentPath(USER, deed(), 'abc')).toBe(`${USER}/abc.pdf`)
  expect(() =>
    documentPath(USER, new File(['x'], 'a.docx', { type: 'application/msword' })),
  ).toThrow()
})

test('an owner uploads a document and sends the lot for review', async () => {
  const calls = mockSubmitFlow()
  const onSubmitted = vi.fn()
  renderWithProviders(<SubmitSection locationId="l1" onSubmitted={onSubmitted} />)

  const send = screen.getByRole('button', { name: 'Dërgo për shqyrtim' })
  expect(send).toBeDisabled()

  await userEvent.upload(screen.getByLabelText('Ngarko dokument'), deed())
  expect(await screen.findByText('fleta-pronesise.pdf')).toBeInTheDocument()

  const upload = calls.find((c) => c.url.includes('/storage/'))!
  // The test helper rebuilds the request from the url only, so the headers are read from the fetch call.
  const [, init] = vi
    .mocked(fetch)
    .mock.calls.find(([input]) => String(input).includes('/storage/'))!
  expect((init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${token}`)
  expect(new URL(upload.url).pathname).toMatch(
    new RegExp(`^/storage/v1/object/verification-documents/${USER}/[^/]+\\.pdf$`),
  )

  await userEvent.click(send)
  expect(await screen.findByText(/U dërgua\. Parkingu është në shqyrtim/)).toBeInTheDocument()
  const submit = calls.find((c) => c.url.endsWith('/api/listings/l1/submit'))!
  const body = (await submit.json()) as { documentPaths: string[] }
  expect(body.documentPaths).toHaveLength(1)
  expect(body.documentPaths[0]).toMatch(new RegExp(`^${USER}/[^/]+\\.pdf$`))
  expect(onSubmitted).toHaveBeenCalled()
})

test('a file that is not a pdf, jpg or png is refused before upload', async () => {
  const calls = mockSubmitFlow()
  renderWithProviders(<SubmitSection locationId="l1" />)

  await userEvent.upload(
    screen.getByLabelText('Ngarko dokument'),
    new File(['x'], 'kontrata.docx', { type: 'application/msword' }),
    { applyAccept: false },
  )

  expect(
    await screen.findByText('Lloji i skedarit nuk pranohet. Zgjidh PDF, JPG ose PNG.'),
  ).toBeInTheDocument()
  expect(calls.some((c) => c.url.includes('/storage/'))).toBe(false)
  expect(screen.getByRole('button', { name: 'Dërgo për shqyrtim' })).toBeDisabled()
})

test('after the lot is created the wizard goes on to photos, then documents and submit', async () => {
  mockSubmitFlow()
  renderWithProviders(<WizardFinish locationId="l1" />)

  expect(screen.getByText('Hapi 4 nga 5')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Pajisjet dhe fotot' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Vazhdo' }))

  expect(screen.getByText('Hapi 5 nga 5')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'E përfundoj më vonë' })).toHaveAttribute(
    'href',
    '/owner/listings/l1',
  )
  await userEvent.upload(screen.getByLabelText('Ngarko dokument'), deed())
  await screen.findByText('fleta-pronesise.pdf')
  await userEvent.click(screen.getByRole('button', { name: 'Dërgo për shqyrtim' }))

  await waitFor(() =>
    expect(
      screen.getByRole('heading', { name: 'Parkingu u dërgua për shqyrtim' }),
    ).toBeInTheDocument(),
  )
  expect(screen.getByRole('link', { name: 'Hap parkingun' })).toHaveAttribute(
    'href',
    '/owner/listings/l1',
  )
})
