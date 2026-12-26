import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { ErrorBox } from '@/components/Feedback'
import { TextField } from '@/components/Field'
import { Button, Notice } from '@/components/ui'
import { profileKeys, saveSignInLanguage } from '@/features/profile/profileApi'
import { AuthFrame, AuthSwitch } from './AuthFrame'
import { isSignInConfigured, signUp } from './session'
import { useReturnTo } from './useReturnTo'

export const MIN_PASSWORD_LENGTH = 8

type Failure = 'exists' | 'weak' | 'other'

export function SignUpPage() {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const returnTo = useReturnTo()
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<Failure | null>(null)
  const [confirmSentTo, setConfirmSentTo] = useState<string | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (password.length < MIN_PASSWORD_LENGTH) {
      setFailed('weak')
      return
    }
    setBusy(true)
    setFailed(null)
    const address = email.trim().toLowerCase()
    try {
      const result = await signUp({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: address,
        password,
      })
      if (result === 'confirmEmail') {
        setConfirmSentTo(address)
        return
      }
      const profile = await saveSignInLanguage(i18n.language)
      if (profile) queryClient.setQueryData(profileKeys.profile, profile)
      navigate(returnTo, { replace: true })
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      setFailed(message === 'exists' || message === 'weak' ? message : 'other')
    } finally {
      setBusy(false)
    }
  }

  if (confirmSentTo) {
    return (
      <AuthFrame title={t('auth.signUp.title')}>
        <Notice tone="success">{t('auth.signUp.confirm', { email: confirmSentTo })}</Notice>
        <AuthSwitch question={t('auth.signUp.confirmed')} action={t('auth.submit')} to="/sign-in" />
      </AuthFrame>
    )
  }

  return (
    <AuthFrame title={t('auth.signUp.title')}>
      {isSignInConfigured() ? (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={t('auth.signUp.firstName')}
              autoComplete="given-name"
              required
              maxLength={80}
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
            />
            <TextField
              label={t('auth.signUp.lastName')}
              autoComplete="family-name"
              required
              maxLength={80}
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
            />
          </div>
          <TextField
            label={t('auth.email')}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <TextField
            label={t('auth.password')}
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            aria-describedby="password-hint"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <p id="password-hint" className="-mt-2 text-sm text-ink-2">
            {t('auth.signUp.passwordHint', { count: MIN_PASSWORD_LENGTH })}
          </p>
          {failed ? <ErrorBox>{t(`auth.signUp.errors.${failed}`)}</ErrorBox> : null}
          <Button type="submit" loading={busy} className="mt-2">
            {busy ? t('auth.signUp.submitting') : t('auth.signUp.submit')}
          </Button>
        </form>
      ) : (
        <Notice tone="warning">{t('auth.notConfigured')}</Notice>
      )}
      <AuthSwitch question={t('auth.signUp.haveAccount')} action={t('auth.submit')} to="/sign-in" />
    </AuthFrame>
  )
}
