import { afterEach, expect, test, vi } from 'vitest'
import { compressImage } from './image'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function mockCanvas(width: number, height: number, compressedBytes: number) {
  const drawImage = vi.fn()
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ width, height, close: vi.fn() })),
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage,
  } as unknown as RenderingContext)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type) =>
    done(new Blob([new Uint8Array(compressedBytes)], { type })),
  )
  return drawImage
}

const photo = (bytes: number) => new File([new Uint8Array(bytes)], 'lot.png', { type: 'image/png' })

test('a large photo is scaled to 1600 px on its long side and saved as JPEG', async () => {
  const drawImage = mockCanvas(4000, 3000, 100)

  const compressed = await compressImage(photo(1000))

  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1600, 1200)
  expect(compressed.type).toBe('image/jpeg')
  expect(compressed.size).toBe(100)
})

test('a small photo is not enlarged', async () => {
  const drawImage = mockCanvas(800, 600, 100)

  await compressImage(photo(1000))

  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 800, 600)
})

test('the original is kept when compressing would make it larger', async () => {
  mockCanvas(800, 600, 2000)
  const original = photo(1000)

  expect(await compressImage(original)).toBe(original)
})
