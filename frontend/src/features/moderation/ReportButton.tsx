import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Flag } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { api, unwrap } from '@/api/http'
import type { components } from '@/api/generated/schema'
import { SelectField, TextAreaField } from '@/components/Field'
import { Sheet } from '@/components/Sheet'
import { Button, ErrorNotice, Notice } from '@/components/ui'
import { useSession } from '@/features/auth/session'

type Category = components['schemas']['ReportCategory']

const categories: Category[] = ['Inaccurate', 'Safety', 'Fraud', 'Inappropriate', 'Other']

/** What is being reported. Exactly one id, matching what the API accepts. */
export type ReportTarget =
  { locationId: string } | { reviewId: string } | { reportedUserId: string }

const schema = z.object({
  category: z.enum(['Inaccurate', 'Safety', 'Fraud', 'Inappropriate', 'Other']),
  description: z.string().trim().min(1, 'required').max(2000),
})

type FormValues = z.infer<typeof schema>

function useCreateReport() {
  return useMutation({
    mutationFn: (body: components['schemas']['CreateReportRequest']) =>
      unwrap(api.POST('/api/reports', { body })),
  })
}

function ReportForm({ target, onClose }: { target: ReportTarget; onClose: () => void }) {
  const { t } = useTranslation()
  const create = useCreateReport()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { category: 'Inaccurate', description: '' },
  })

  const submit = handleSubmit((values) => create.mutate({ ...target, ...values }))

  if (create.isSuccess) {
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="success">{t('report.sent')}</Notice>
        <Button onClick={onClose}>{t('common.close')}</Button>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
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
        {errors.description ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {t('report.descriptionRequired')}
          </p>
        ) : null}
      </div>
      <ErrorNotice error={create.error} />
      <div className="flex flex-col gap-2 sm:flex-row-reverse sm:justify-start">
        <Button type="submit" loading={create.isPending}>
          {t('report.submit')}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
      </div>
    </form>
  )
}

/**
 * Drop this next to a lot, a review or a profile. Opens a small form and sends the report to the admins.
 * Only signed-in users can report, so it renders nothing otherwise.
 */
export function ReportButton({ target }: { target: ReportTarget }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const signedIn = useSession((state) => state.session !== null)

  if (!signedIn) return null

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
        <ReportForm target={target} onClose={() => setOpen(false)} />
      </Sheet>
    </>
  )
}
