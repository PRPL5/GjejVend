import { ChevronLeft, ChevronRight, ImageOff, X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { photoUrl, usePhotos } from '@/features/search/api'

const roundButton =
  'absolute grid size-11 place-items-center rounded-full bg-surface text-ink shadow-sh-1 transition-colors hover:bg-paper-2'

type ViewerProps = { urls: string[]; name: string; start: number; onClose: () => void }

export function PhotoViewer({ urls, name, start, onClose }: ViewerProps) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const [index, setIndex] = useState(start)
  const close = () => dialog.current?.close()
  const move = (step: number) => setIndex((index + step + urls.length) % urls.length)

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft') move(-1)
    if (event.key === 'ArrowRight') move(1)
  }

  return (
    <dialog
      ref={dialog}
      aria-label={name}
      onClose={onClose}
      onKeyDown={onKeyDown}
      onClick={(event) => event.target === event.currentTarget && close()}
      className="m-0 h-dvh max-h-none w-full max-w-none items-center justify-center bg-ink/95 px-4 py-18 open:flex sm:px-20"
    >
      <img
        src={urls[index]}
        alt={t('lot.photo', { n: index + 1 })}
        className="max-h-full max-w-full rounded-card object-contain"
      />
      <button
        type="button"
        onClick={close}
        aria-label={t('common.close')}
        className={`${roundButton} top-4 right-4`}
      >
        <X aria-hidden className="size-5" />
      </button>
      {urls.length > 1 ? (
        <>
          <button
            type="button"
            onClick={() => move(-1)}
            aria-label={t('lot.previousPhoto')}
            className={`${roundButton} bottom-4 left-4 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2`}
          >
            <ChevronLeft aria-hidden className="size-5" />
          </button>
          <button
            type="button"
            onClick={() => move(1)}
            aria-label={t('lot.nextPhoto')}
            className={`${roundButton} right-4 bottom-4 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2`}
          >
            <ChevronRight aria-hidden className="size-5" />
          </button>
          <span className="tabular absolute bottom-6 left-1/2 -translate-x-1/2 text-sm font-semibold text-surface">
            {index + 1} / {urls.length}
          </span>
        </>
      ) : null}
    </dialog>
  )
}

export function PhotoButton({
  url,
  alt,
  onClick,
}: {
  url: string
  alt: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group isolate size-full min-h-0 cursor-zoom-in overflow-hidden focus-visible:-outline-offset-4"
    >
      <img
        src={url}
        alt={alt}
        className="relative -z-1 size-full object-cover transition-transform duration-(--duration-enter) ease-(--ease-out) group-hover:scale-103 group-focus-visible:scale-103"
      />
    </button>
  )
}

export function Gallery({ locationId, name }: { locationId: string; name: string }) {
  const { t } = useTranslation()
  const photos = usePhotos(locationId)
  const [viewing, setViewing] = useState<number | null>(null)
  const urls = (photos.data ?? []).map(photoUrl).filter((url): url is string => url !== null)

  if (urls.length === 0) {
    return (
      <div className="grid h-72 place-items-center rounded-card bg-paper-2 text-ink-3 sm:h-96">
        <span className="flex flex-col items-center gap-2">
          <ImageOff aria-hidden className="size-6" />
          {t('lot.noPhotos')}
        </span>
      </div>
    )
  }

  const thumbnail = (url: string, index: number, alt: string) => (
    <PhotoButton key={url} url={url} alt={alt} onClick={() => setViewing(index)} />
  )
  const [first = '', ...rest] = urls

  return (
    <>
      <div className="grid h-72 gap-2 overflow-hidden rounded-card sm:h-96 sm:grid-cols-[2fr_1fr]">
        {thumbnail(first, 0, `${name}, ${t('lot.photo', { n: 1 })}`)}
        {rest.length > 0 ? (
          <div className="hidden min-h-0 grid-rows-2 gap-2 sm:grid">
            {rest
              .slice(0, 2)
              .map((url, index) => thumbnail(url, index + 1, t('lot.photo', { n: index + 2 })))}
          </div>
        ) : null}
      </div>
      {viewing !== null ? (
        <PhotoViewer urls={urls} name={name} start={viewing} onClose={() => setViewing(null)} />
      ) : null}
    </>
  )
}
