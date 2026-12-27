import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { toast } from '@/lib/toast'
import { Toaster } from './Toaster'

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }))
afterEach(() => vi.useRealTimers())

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

test('a toast leaves by itself, but not while the pointer rests on it', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Toaster />)
  act(() => toast.success('U ruajt.'))

  await user.hover(screen.getByText('U ruajt.'))
  wait(20_000)
  expect(screen.getByRole('status')).toHaveTextContent('U ruajt.')

  await user.unhover(screen.getByText('U ruajt.'))
  wait(6_000)
  expect(screen.queryByText('U ruajt.')).not.toBeInTheDocument()
})

test('the same message shows once, and a sticky one stays until it is dismissed', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Toaster />)
  act(() => {
    toast.error('Gabim')
    toast.error('Gabim')
    toast.warning('Pa lidhje', { sticky: true })
  })
  expect(screen.getAllByText('Gabim')).toHaveLength(1)

  wait(20_000)
  expect(screen.queryByText('Gabim')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Mbylle njoftimin' }))
  expect(screen.queryByText('Pa lidhje')).not.toBeInTheDocument()
})
