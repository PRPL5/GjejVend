import { ApiError } from '@/api/http'
import i18n from '@/i18n'

const CODE = /^[a-z_]+$/
const CODE_TEXTS = [
  'bookings:errors',
  'profile:errors',
  'listings:photos.errors',
  'listings:submit.errors',
  'translation:admin.users.errors',
]

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const code = error.code ?? error.message
    const known = CODE_TEXTS.map((group) => `${group}.${code}`).find((key) => i18n.exists(key))
    if (CODE.test(code) && known) return i18n.t(known)
    if (error.status === 0) return i18n.t('common.errors.network')
    if (error.status === 401) return i18n.t('common.errors.unauthorized')
    if (error.status < 500 && error.message && !error.message.startsWith('HTTP '))
      return error.message
  }
  return i18n.t('common.errors.generic')
}
