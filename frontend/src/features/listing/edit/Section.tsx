import type { FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Card } from '@/components/ui'

export function Section({
  title,
  children,
  onSubmit,
  saveLabel,
}: {
  title: string
  children: ReactNode
  onSubmit?: () => void
  saveLabel?: string
}) {
  const { t } = useTranslation('listings')
  const content = (
    <>
      {children}
      {onSubmit ? (
        <div className="flex justify-end">
          <Button type="submit">{saveLabel ?? t('edit.save')}</Button>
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
