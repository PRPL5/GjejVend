import { Star, Trash2, UserRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@/api/http'
import { SelectField, TextField } from '@/components/Field'
import { ErrorMessage, StatusDot } from '@/components/Feedback'
import { Button, Card, Loading, Notice, PageHeader } from '@/components/ui'
import { VEHICLE_TYPES, type VehicleType } from '@/features/listing/lotsApi'
import {
  applyLanguage,
  avatarUrl,
  LANGUAGES,
  useAddVehicle,
  useDeleteAccount,
  useDeleteVehicle,
  useProfile,
  useSaveProfile,
  useUpdateVehicle,
  useUploadAvatar,
  useVehicles,
  type Profile,
  type Vehicle,
} from './profileApi'

export const PLATE_PATTERN = '[A-Za-z0-9][A-Za-z0-9 \\-]{1,14}'

const NOTIFICATIONS = ['notifyBooking', 'notifyEmail', 'notifyPush', 'notifyMarketing'] as const

export function ProfileError({ error }: { error: unknown }) {
  const { t, i18n } = useTranslation('profile')
  if (error instanceof ApiError) {
    const key = `errors.${error.code ?? error.message}`
    if (i18n.exists(`profile:${key}`)) return <ErrorMessage error={new ApiError(400, t(key))} />
  }
  return <ErrorMessage error={error} />
}

export function ProfilePage() {
  const { t } = useTranslation('profile')
  const profile = useProfile()

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={t('title')} description={t('sub')} />
      {profile.isPending ? <Loading /> : null}
      {profile.isError ? (
        <ErrorMessage error={profile.error} onRetry={() => void profile.refetch()} />
      ) : null}
      {profile.isSuccess ? <ProfileForm profile={profile.data} /> : null}
      <VehiclesCard />
      <DeleteAccountCard />
    </div>
  )
}

function DeleteAccountCard() {
  const { t } = useTranslation('profile')
  const remove = useDeleteAccount()
  const [confirming, setConfirming] = useState(false)

  return (
    <Card title={t('account.title')}>
      <div className="flex flex-col gap-4">
        <p className="text-ink-2">{t('account.sub')}</p>
        {remove.isError ? <ProfileError error={remove.error} /> : null}
        {confirming ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-danger p-4">
            <p className="font-bold">{t('account.confirm')}</p>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="danger"
                loading={remove.isPending}
                onClick={() => remove.mutate()}
              >
                {t('account.yes')}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setConfirming(false)}>
                {t('account.cancel')}
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <Button type="button" variant="secondary" onClick={() => setConfirming(true)}>
              <Trash2 aria-hidden size={18} />
              {t('account.delete')}
            </Button>
          </div>
        )}
      </div>
    </Card>
  )
}

function ProfileForm({ profile }: { profile: Profile }) {
  const { t } = useTranslation('profile')
  const save = useSaveProfile()
  const upload = useUploadAvatar()
  const [form, setForm] = useState({
    firstName: profile.firstName ?? '',
    lastName: profile.lastName ?? '',
    phone: profile.phone ?? '',
    avatarPath: profile.avatarPath ?? null,
    preferredLanguage: profile.preferredLanguage ?? 'Sq',
    notifyEmail: profile.notifyEmail ?? true,
    notifyPush: profile.notifyPush ?? true,
    notifyBooking: profile.notifyBooking ?? true,
    notifyMarketing: profile.notifyMarketing ?? false,
  })

  const change = (patch: Partial<typeof form>) => {
    save.reset()
    setForm((current) => ({ ...current, ...patch }))
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(form, { onSuccess: (saved) => applyLanguage(saved.preferredLanguage) })
  }

  return (
    <form className="flex flex-col gap-6" onSubmit={submit}>
      <Card title={t('sections.personal')}>
        <div className="flex items-center gap-4">
          {form.avatarPath ? (
            <img
              src={avatarUrl(form.avatarPath)}
              alt={t('avatar.alt')}
              className="size-16 rounded-full object-cover shadow-sh-1"
            />
          ) : (
            <span className="grid size-16 place-items-center rounded-full bg-paper-2 text-ink-3">
              <UserRound aria-hidden className="size-7" />
            </span>
          )}
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-medium text-ink">
            {t('avatar.label')}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={upload.isPending}
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) upload.mutate(file, { onSuccess: (avatarPath) => change({ avatarPath }) })
              }}
              className="w-full min-w-0 text-sm text-ink-2 file:mr-3 file:min-h-10 file:rounded-full file:border file:border-field-edge file:bg-surface file:px-4 file:font-bold"
            />
            <span className="text-ink-3">{t('avatar.hint')}</span>
          </label>
        </div>
        {upload.isPending ? <Loading /> : null}
        {upload.error ? <ProfileError error={upload.error} /> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('fields.firstName')}
            autoComplete="given-name"
            maxLength={80}
            value={form.firstName}
            onChange={(e) => change({ firstName: e.target.value })}
          />
          <TextField
            label={t('fields.lastName')}
            autoComplete="family-name"
            maxLength={80}
            value={form.lastName}
            onChange={(e) => change({ lastName: e.target.value })}
          />
          <TextField
            label={t('fields.phone')}
            type="tel"
            autoComplete="tel"
            placeholder="+383 44 123 456"
            pattern="\+?[0-9 ]{6,20}"
            value={form.phone}
            onChange={(e) => change({ phone: e.target.value })}
          />
          <TextField
            label={t('fields.email')}
            type="email"
            value={profile.email ?? ''}
            disabled
            readOnly
          />
        </div>
      </Card>

      <Card title={t('sections.preferences')}>
        <SelectField
          label={t('fields.language')}
          value={form.preferredLanguage}
          onChange={(e) =>
            change({ preferredLanguage: e.target.value as typeof form.preferredLanguage })
          }
        >
          {LANGUAGES.map((lng) => (
            <option key={lng} value={lng}>
              {t(`languages.${lng}`)}
            </option>
          ))}
        </SelectField>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-sm font-medium text-ink">{t('fields.notifications')}</legend>
          {NOTIFICATIONS.map((key) => (
            <label key={key} className="flex min-h-11 items-center gap-3 text-ink">
              <input
                type="checkbox"
                className="size-5 accent-ink"
                checked={form[key]}
                onChange={(e) => change({ [key]: e.target.checked })}
              />
              {t(`notifications.${key}`)}
            </label>
          ))}
        </fieldset>
      </Card>

      {save.error ? <ProfileError error={save.error} /> : null}
      {save.isSuccess ? <Notice tone="success">{t('saved')}</Notice> : null}
      <div className="flex justify-end">
        <Button type="submit" loading={save.isPending} disabled={upload.isPending}>
          {t('save')}
        </Button>
      </div>
    </form>
  )
}

function VehiclesCard() {
  const { t } = useTranslation('profile')
  const vehicles = useVehicles()

  return (
    <Card title={t('sections.vehicles')}>
      <p className="text-ink-2">{t('vehicles.sub')}</p>
      {vehicles.isPending ? <Loading /> : null}
      {vehicles.isError ? (
        <ErrorMessage error={vehicles.error} onRetry={() => void vehicles.refetch()} />
      ) : null}
      {vehicles.isSuccess && vehicles.data.length === 0 ? (
        <p className="text-ink-3">{t('vehicles.empty')}</p>
      ) : null}
      {vehicles.isSuccess && vehicles.data.length > 0 ? (
        <ul className="flex flex-col divide-y divide-paper-3">
          {vehicles.data.map((vehicle) => (
            <VehicleRow key={vehicle.id} vehicle={vehicle} />
          ))}
        </ul>
      ) : null}
      <AddVehicleForm />
    </Card>
  )
}

function VehicleRow({ vehicle }: { vehicle: Vehicle }) {
  const { t } = useTranslation('profile')
  const { t: tl } = useTranslation('listings')
  const update = useUpdateVehicle()
  const remove = useDeleteVehicle()
  const type = vehicle.vehicleType ?? 'Car'

  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="tabular rounded-md border-2 border-ink px-2 py-0.5 font-mono text-lg font-bold tracking-wider">
          {vehicle.plate}
        </span>
        <span className="text-ink-2">
          {[tl(`features.vehicleTypes.${type}`), vehicle.label].filter(Boolean).join(' · ')}
        </span>
        {vehicle.isDefault ? <StatusDot tone="available">{t('vehicles.default')}</StatusDot> : null}
        <span className="ml-auto flex gap-1">
          {!vehicle.isDefault ? (
            <Button
              variant="ghost"
              loading={update.isPending}
              onClick={() =>
                update.mutate({
                  id: vehicle.id,
                  body: {
                    plate: vehicle.plate ?? '',
                    vehicleType: type,
                    label: vehicle.label,
                    isDefault: true,
                  },
                })
              }
            >
              <Star aria-hidden className="size-4" />
              {t('vehicles.makeDefault')}
            </Button>
          ) : null}
          <Button
            variant="ghost"
            loading={remove.isPending}
            aria-label={t('vehicles.delete', { plate: vehicle.plate })}
            onClick={() => remove.mutate(vehicle.id)}
          >
            <Trash2 aria-hidden className="size-4" />
          </Button>
        </span>
      </div>
      {update.error ? <ProfileError error={update.error} /> : null}
      {remove.error ? <ProfileError error={remove.error} /> : null}
    </li>
  )
}

function AddVehicleForm() {
  const { t } = useTranslation('profile')
  const { t: tl } = useTranslation('listings')
  const add = useAddVehicle()
  const [plate, setPlate] = useState('')
  const [vehicleType, setVehicleType] = useState<VehicleType>('Car')
  const [label, setLabel] = useState('')
  const [isDefault, setIsDefault] = useState(false)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    add.mutate(
      { plate, vehicleType, label: label || null, isDefault },
      {
        onSuccess: () => {
          setPlate('')
          setLabel('')
          setIsDefault(false)
        },
      },
    )
  }

  return (
    <form className="flex flex-col gap-4 border-t border-paper-3 pt-4" onSubmit={submit}>
      <h3 className="font-bold">{t('vehicles.add')}</h3>
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          label={t('vehicles.plate')}
          placeholder="01-234-AB"
          required
          pattern={PLATE_PATTERN}
          title={t('vehicles.plateHint')}
          className="uppercase"
          value={plate}
          onChange={(e) => {
            add.reset()
            setPlate(e.target.value)
          }}
        />
        <SelectField
          label={t('vehicles.type')}
          value={vehicleType}
          onChange={(e) => setVehicleType(e.target.value as VehicleType)}
        >
          {VEHICLE_TYPES.map((type) => (
            <option key={type} value={type}>
              {tl(`features.vehicleTypes.${type}`)}
            </option>
          ))}
        </SelectField>
        <TextField
          label={t('vehicles.label')}
          placeholder={t('vehicles.labelPlaceholder')}
          maxLength={40}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
      </div>
      <label className="flex min-h-11 items-center gap-3 text-ink">
        <input
          type="checkbox"
          className="size-5 accent-ink"
          checked={isDefault}
          onChange={(e) => setIsDefault(e.target.checked)}
        />
        {t('vehicles.setDefault')}
      </label>
      {add.error ? <ProfileError error={add.error} /> : null}
      <div className="flex justify-end">
        <Button type="submit" variant="dark" loading={add.isPending}>
          {t('vehicles.save')}
        </Button>
      </div>
    </form>
  )
}
