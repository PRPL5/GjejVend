import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { FieldError, TextField } from '@/components/Field'
import { Button } from '@/components/ui'
import { toast } from '@/lib/toast'
import { profileKeys, saveSignInLanguage } from '@/features/profile/profileApi'
import { AuthFrame, AuthSwitch } from './AuthFrame'
import { isSignInConfigured, signUp } from './session'
import { useReturnTo } from './useReturnTo'

export const MIN_PASSWORD_LENGTH = 8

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
  const [weak, setWeak] = useState(false)
  const [confirmSentTo, setConfirmSentTo] = useState<string | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (password.length < MIN_PASSWORD_LENGTH) {
      setWeak(true)
      return
    }
    setBusy(true)
    setWeak(false)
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
      if (message === 'weak') setWeak(true)
      else toast.error(t(`auth.signUp.errors.${message === 'exists' ? 'exists' : 'other'}`))
    } finally {
      setBusy(false)
    }
  }

  if (confirmSentTo) {
    return (
      <AuthFrame title={t('auth.signUp.title')}>
        <p role="status">{t('auth.signUp.confirm', { email: confirmSentTo })}</p>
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
          {weak ? <FieldError>{t('auth.signUp.errors.weak')}</FieldError> : null}
          <Button type="submit" loading={busy} className="mt-2">
            {busy ? t('auth.signUp.submitting') : t('auth.signUp.submit')}
          </Button>
        </form>
      ) : (
        <p className="text-ink-2">{t('auth.notConfigured')}</p>
      )}
      <AuthSwitch question={t('auth.signUp.haveAccount')} action={t('auth.submit')} to="/sign-in" />
    </AuthFrame>
  )
}
