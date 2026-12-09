import { FilePlus, FileText, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Notice } from '@/components/ui'
import { MAX_DOCUMENTS, useSubmitForReview, useUploadDocument } from '../lotsApi'
import { SaveError, Section } from './Section'

type Uploaded = { path: string; name: string }

/**
 * The owner side of the publish flow (M1): upload 1–5 documents that prove the owner may rent the
 * lot out, then send it to the admins (Draft or Rejected → PendingReview). The admins decide in M3.
 */
export function SubmitSection({
  locationId,
  onSubmitted,
}: {
  locationId: string
  onSubmitted?: () => void
}) {
  const { t } = useTranslation('listings')
  const upload = useUploadDocument()
  const submit = useSubmitForReview(locationId)
  const [documents, setDocuments] = useState<Uploaded[]>([])
  const input = useRef<HTMLInputElement>(null)
  const full = documents.length >= MAX_DOCUMENTS
  const error = upload.error ?? submit.error

  if (submit.isSuccess) {
    return (
      <Section title={t('submit.title')}>
        <Notice tone="success">{t('submit.sent')}</Notice>
      </Section>
    )
  }

  return (
    <Section title={t('submit.title')}>
      <p className="text-ink-2">{t('submit.intro')}</p>

      {documents.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {documents.map((document) => (
            <li
              key={document.path}
              className="flex items-center justify-between gap-3 rounded-2xl bg-paper-2 px-4 py-3"
            >
              <span className="flex min-w-0 items-center gap-2">
                <FileText aria-hidden className="size-4 shrink-0" />
                <span className="truncate">{document.name}</span>
              </span>
              <Button
                variant="ghost"
                className="min-h-11 px-3 text-sm"
                aria-label={t('submit.remove', { name: document.name })}
                onClick={() =>
                  setDocuments((current) => current.filter((d) => d.path !== document.path))
                }
              >
                <X aria-hidden className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? <SaveError error={error} /> : null}

      <div className="flex flex-col items-start gap-2">
        <input
          ref={input}
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          className="sr-only"
          aria-label={t('submit.upload')}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            submit.reset()
            upload.mutate(file, {
              onSuccess: (path) =>
                setDocuments((current) => [...current, { path, name: file.name }]),
            })
          }}
        />
        <Button
          variant="secondary"
          loading={upload.isPending}
          disabled={full}
          onClick={() => input.current?.click()}
        >
          <FilePlus aria-hidden className="size-4" />
          {upload.isPending ? t('submit.uploading') : t('submit.upload')}
        </Button>
        <p className="text-sm text-ink-3">{t('submit.hint')}</p>
      </div>

      <div className="flex justify-end border-t border-line pt-4">
        <Button
          loading={submit.isPending}
          disabled={documents.length === 0 || upload.isPending}
          onClick={() =>
            submit.mutate(
              documents.map((d) => d.path),
              { onSuccess: () => onSubmitted?.() },
            )
          }
        >
          {submit.isPending ? t('submit.sending') : t('submit.send')}
        </Button>
      </div>
    </Section>
  )
}
