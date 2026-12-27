import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { TextField } from '@/components/Field'
import { Button } from '@/components/ui'
import { toast } from '@/lib/toast'
import { AuthFrame, AuthSwitch } from './AuthFrame'
import { isSignInConfigured, requestPasswordReset } from './session'

export function ForgotPasswordPage() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    const address = email.trim().toLowerCase()
    try {
      await requestPasswordReset(address)
      setSentTo(address)
    } catch (error) {
      const tooSoon = error instanceof Error && error.message === 'wait'
      toast.error(t(tooSoon ? 'auth.forgot.wait' : 'common.errors.generic'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthFrame title={t('auth.forgot.title')}>
      {!isSignInConfigured() ? (
        <p className="text-ink-2">{t('auth.notConfigured')}</p>
      ) : sentTo ? (
        <p role="status">{t('auth.forgot.sent', { email: sentTo })}</p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <p className="text-ink-2">{t('auth.forgot.intro')}</p>
          <TextField
            label={t('auth.email')}
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Button type="submit" loading={busy} className="mt-2">
            {t('auth.forgot.submit')}
          </Button>
        </form>
      )}
      <AuthSwitch question={t('auth.forgot.remembered')} action={t('auth.submit')} to="/sign-in" />
    </AuthFrame>
  )
}
