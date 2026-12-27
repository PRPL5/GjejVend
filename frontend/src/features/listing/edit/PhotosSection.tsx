import { ImagePlus, Star } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EmptyState, ErrorMessage } from '@/components/Feedback'
import { Button, Loading } from '@/components/ui'
import { PhotoViewer } from '@/features/discover/Gallery'
import { photoUrl } from '@/features/search/api'
import { useDeletePhoto, useLotPhotos, useSetPrimaryPhoto, useUploadPhoto } from '../lotsApi'
import { SaveError, Section } from './Section'

const MAX_PHOTOS = 10

export function PhotosSection({ locationId }: { locationId: string }) {
  const { t } = useTranslation('listings')
  const photos = useLotPhotos(locationId)
  const upload = useUploadPhoto(locationId)
  const primary = useSetPrimaryPhoto(locationId)
  const remove = useDeletePhoto(locationId)
  const input = useRef<HTMLInputElement>(null)
  const [viewing, setViewing] = useState<string | null>(null)
  const urls = (photos.data ?? []).map(photoUrl).filter((url): url is string => url !== null)
  const full = (photos.data?.length ?? 0) >= MAX_PHOTOS
  const error = upload.error ?? primary.error ?? remove.error

  return (
    <Section title={t('edit.sections.photos')}>
      {photos.isPending ? <Loading /> : null}
      {photos.isError ? (
        <ErrorMessage error={photos.error} onRetry={() => void photos.refetch()} />
      ) : null}
      {photos.isSuccess && photos.data.length === 0 ? (
        <EmptyState>{t('photos.empty')}</EmptyState>
      ) : null}
      {photos.isSuccess && photos.data.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.data.map((photo, index) => {
            const url = photoUrl(photo)
            return (
              <li key={photo.id} className="flex flex-col gap-2">
                <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-paper-2">
                  {url ? (
                    <button
                      type="button"
                      onClick={() => setViewing(url)}
                      className="size-full cursor-zoom-in focus-visible:-outline-offset-4"
                    >
                      <img
                        src={url}
                        alt={t('photos.alt', { n: index + 1 })}
                        className="size-full object-cover"
                      />
                    </button>
                  ) : null}
                  {photo.isPrimary ? (
                    <span className="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-ink px-2 py-1 text-xs font-bold text-surface">
                      <Star aria-hidden className="size-3 fill-surface" />
                      {t('photos.primary')}
                    </span>
                  ) : null}
                </div>
                <span className="flex flex-wrap gap-1">
                  {!photo.isPrimary ? (
                    <Button
                      variant="secondary"
                      className="min-h-11 px-3 text-sm"
                      onClick={() => primary.mutate(photo.id ?? '')}
                    >
                      {t('photos.makePrimary')}
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    className="min-h-11 px-3 text-sm"
                    onClick={() => remove.mutate(photo.id ?? '')}
                  >
                    {t('photos.delete')}
                  </Button>
                </span>
              </li>
            )
          })}
        </ul>
      ) : null}

      {viewing !== null ? (
        <PhotoViewer
          urls={urls}
          name={t('edit.sections.photos')}
          start={urls.indexOf(viewing)}
          onClose={() => setViewing(null)}
        />
      ) : null}

      {error ? <SaveError error={error} /> : null}

      <div className="flex flex-col items-start gap-2 border-t border-line pt-4">
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-label={t('photos.upload')}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) {
              primary.reset()
              remove.reset()
              upload.mutate(file)
            }
          }}
        />
        <Button
          variant="secondary"
          loading={upload.isPending}
          disabled={full}
          onClick={() => input.current?.click()}
        >
          <ImagePlus aria-hidden className="size-4" />
          {upload.isPending ? t('photos.uploading') : t('photos.upload')}
        </Button>
        <p className="text-sm text-ink-3">{t('photos.hint')}</p>
      </div>
    </Section>
  )
}
