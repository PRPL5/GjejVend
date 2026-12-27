import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Flag } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { api, unwrap } from '@/api/http'
import type { components } from '@/api/generated/schema'
import { FieldError, SelectField, TextAreaField } from '@/components/Field'
import { Sheet } from '@/components/Sheet'
import { Button } from '@/components/ui'
import { useSession } from '@/features/auth/session'

type Category = components['schemas']['ReportCategory']

const categories: Category[] = ['Inaccurate', 'Safety', 'Fraud', 'Inappropriate', 'Other']

export type ReportTarget =
  { locationId: string } | { reviewId: string } | { reportedUserId: string }

const schema = z.object({
  category: z.enum(['Inaccurate', 'Safety', 'Fraud', 'Inappropriate', 'Other']),
  description: z.string().trim().min(1, 'required').max(2000),
})

type FormValues = z.infer<typeof schema>

const emptyReport: FormValues = { category: 'Inaccurate', description: '' }

function useCreateReport() {
  return useMutation({
    mutationFn: (body: components['schemas']['CreateReportRequest']) =>
      unwrap(api.POST('/api/reports', { body })),
    meta: { success: 'report.sent' },
  })
}

function ReportForm({
  draft,
  onSend,
  onClose,
}: {
  draft: FormValues
  onSend: (values: FormValues) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: draft })

  return (
    <form onSubmit={handleSubmit(onSend)} className="flex flex-col gap-4">
      <SelectField label={t('report.category')} {...register('category')}>
        {categories.map((category) => (
          <option key={category} value={category}>
            {t(`report.categories.${category}`)}
          </option>
        ))}
      </SelectField>
      <div className="flex flex-col gap-1.5">
        <TextAreaField
          label={t('report.description')}
          placeholder={t('report.descriptionPlaceholder')}
          aria-invalid={errors.description ? true : undefined}
          {...register('description')}
        />
        {errors.description ? <FieldError>{t('report.descriptionRequired')}</FieldError> : null}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row-reverse sm:justify-start">
        <Button type="submit">{t('report.submit')}</Button>
        <Button variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
      </div>
    </form>
  )
}

export function ReportButton({ target }: { target: ReportTarget }) {
  const { t } = useTranslation()
  const create = useCreateReport()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(emptyReport)
  const signedIn = useSession((state) => state.session !== null)

  if (!signedIn) return null

  function send(values: FormValues) {
    setOpen(false)
    setDraft(emptyReport)
    create.mutate(
      { ...target, ...values },
      {
        onError: () => {
          setDraft(values)
          setOpen(true)
        },
      },
    )
  }

  return (
    <>
      <Button
        variant="ghost"
        className="min-h-9 px-3 text-sm text-ink-2"
        onClick={() => setOpen(true)}
      >
        <Flag aria-hidden className="size-4" />
        {t('report.button')}
      </Button>
      <Sheet open={open} title={t('report.title')} onClose={() => setOpen(false)}>
        <ReportForm draft={draft} onSend={send} onClose={() => setOpen(false)} />
      </Sheet>
    </>
  )
}
