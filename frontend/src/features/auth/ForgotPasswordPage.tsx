import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorBox } from '@/components/Feedback'
import { TextField } from '@/components/Field'
import { Button, Notice } from '@/components/ui'
import { AuthFrame, AuthSwitch } from './AuthFrame'
import { isSignInConfigured, requestPasswordReset } from './session'

export function ForgotPasswordPage() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<'wait' | 'other' | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setFailed(null)
    const address = email.trim().toLowerCase()
    try {
      await requestPasswordReset(address)
      setSentTo(address)
    } catch (error) {
      setFailed(error instanceof Error && error.message === 'wait' ? 'wait' : 'other')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthFrame title={t('auth.forgot.title')}>
      {!isSignInConfigured() ? (
        <Notice tone="warning">{t('auth.notConfigured')}</Notice>
      ) : sentTo ? (
        <Notice tone="success">{t('auth.forgot.sent', { email: sentTo })}</Notice>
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
          {failed ? (
            <ErrorBox>
              {failed === 'wait' ? t('auth.forgot.wait') : t('common.errors.generic')}
            </ErrorBox>
          ) : null}
          <Button type="submit" loading={busy} className="mt-2">
            {t('auth.forgot.submit')}
          </Button>
        </form>
      )}
      <AuthSwitch question={t('auth.forgot.remembered')} action={t('auth.submit')} to="/sign-in" />
    </AuthFrame>
  )
}
