import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { json, mockApi, renderWithProviders, route } from '@/test-utils'
import { Gallery } from './Gallery'

vi.mock('@/lib/env', async (original) => ({
  ...(await original<typeof import('@/lib/env')>()),
  SUPABASE_URL: 'http://storage.test',
}))

afterEach(() => vi.unstubAllGlobals())

const photo = (n: number) => ({
  id: `p${n}`,
  storagePath: `l1/${n}.jpg`,
  sortOrder: n,
  isPrimary: n === 1,
})

async function openSecondPhoto() {
  mockApi((request) =>
    route(request, 'GET', '/api/listings/l1/photos') ? json([1, 2, 3].map(photo)) : undefined,
  )
  renderWithProviders(<Gallery locationId="l1" name="Parking Qendra" />)
  await userEvent.click(await screen.findByRole('button', { name: 'Foto e parkingut 2' }))
}

test('clicking a photo opens it full size and the arrows move through the rest', async () => {
  await openSecondPhoto()
  const viewer = screen.getByRole('dialog', { name: 'Parking Qendra' })
  expect(viewer.querySelector('img')).toHaveAttribute('src', expect.stringContaining('l1/2.jpg'))

  await userEvent.click(screen.getByRole('button', { name: 'Fotoja tjetër' }))
  expect(viewer.querySelector('img')).toHaveAttribute('src', expect.stringContaining('l1/3.jpg'))

  await userEvent.keyboard('{ArrowRight}')
  expect(viewer.querySelector('img')).toHaveAttribute('src', expect.stringContaining('l1/1.jpg'))
})

test('the full size photo can be closed', async () => {
  await openSecondPhoto()

  await userEvent.click(screen.getByRole('button', { name: 'Mbyll' }))

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
