import type { FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@/api/http'
import { ErrorMessage } from '@/components/Feedback'
import { Button, Card, Notice } from '@/components/ui'

type SaveState = { isPending: boolean; isSuccess: boolean; error: unknown }

/** One editable part of a lot: a card with its own form, save button, saved notice and error. */
export function Section({
  title,
  children,
  save,
  onSubmit,
  saveLabel,
}: {
  title: string
  children: ReactNode
  save?: SaveState
  onSubmit?: () => void
  saveLabel?: string
}) {
  const { t } = useTranslation('listings')
  const content = (
    <>
      {children}
      {save?.error ? <SaveError error={save.error} /> : null}
      {save?.isSuccess ? <Notice tone="success">{t('edit.saved')}</Notice> : null}
      {onSubmit ? (
        <div className="flex justify-end">
          <Button type="submit" loading={save?.isPending}>
            {save?.isPending ? t('edit.saving') : (saveLabel ?? t('edit.save'))}
          </Button>
        </div>
      ) : null}
    </>
  )

  return (
    <Card title={title}>
      {onSubmit ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            onSubmit()
          }}
        >
          {content}
        </form>
      ) : (
        content
      )}
    </Card>
  )
}

/** Shows our own photo and document errors in words; everything else uses the shared API error text. */
export function SaveError({ error }: { error: unknown }) {
  const { t, i18n } = useTranslation('listings')
  if (error instanceof ApiError) {
    for (const group of ['photos', 'submit']) {
      const key = `${group}.errors.${error.message}`
      if (i18n.exists(`listings:${key}`)) {
        return <ErrorMessage error={new ApiError(400, t(key))} />
      }
    }
  }
  return <ErrorMessage error={error} />
}
