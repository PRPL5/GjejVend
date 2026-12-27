import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { json, mockApi, renderWithProviders, route } from '@/test-utils'
import { PhotosSection } from './PhotosSection'

vi.mock('@/lib/env', async (original) => ({
  ...(await original<typeof import('@/lib/env')>()),
  SUPABASE_URL: 'http://storage.test',
}))

afterEach(() => vi.unstubAllGlobals())

test('the owner opens a photo full size and moves to the next one', async () => {
  mockApi((request) =>
    route(request, 'GET', '/api/listings/l1/photos')
      ? json([1, 2].map((n) => ({ id: `p${n}`, storagePath: `l1/${n}.jpg`, isPrimary: n === 1 })))
      : undefined,
  )
  renderWithProviders(<PhotosSection locationId="l1" />)

  await userEvent.click(await screen.findByRole('button', { name: 'Foto 2' }))

  const viewer = screen.getByRole('dialog')
  expect(viewer.querySelector('img')).toHaveAttribute('src', expect.stringContaining('l1/2.jpg'))
  await userEvent.click(screen.getByRole('button', { name: 'Fotoja tjetër' }))
  expect(viewer.querySelector('img')).toHaveAttribute('src', expect.stringContaining('l1/1.jpg'))
})
