import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { ErrorBox } from '@/components/Feedback'
import { TextField } from '@/components/Field'
import { Button, Notice } from '@/components/ui'
import { isDeletedAccount, profileKeys, saveSignInLanguage } from '@/features/profile/profileApi'
import { AuthFrame, AuthSwitch } from './AuthFrame'
import { isSignInConfigured, signIn, signOut } from './session'
import { useReturnTo } from './useReturnTo'

export function SignInPage() {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const returnTo = useReturnTo()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<'invalid' | 'deleted' | 'other' | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setFailed(null)
    try {
      await signIn(email.trim(), password)
      const profile = await saveSignInLanguage(i18n.language)
      if (profile) queryClient.setQueryData(profileKeys.profile, profile)
      else queryClient.removeQueries({ queryKey: profileKeys.profile })
      navigate(returnTo, { replace: true })
    } catch (error) {
      if (isDeletedAccount(error)) {
        signOut()
        setFailed('deleted')
        return
      }
      setFailed(error instanceof Error && error.message === 'invalid' ? 'invalid' : 'other')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthFrame title={t('auth.title')}>
      {isSignInConfigured() ? (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <TextField
            label={t('auth.email')}
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <TextField
            label={t('auth.password')}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {failed ? (
            <ErrorBox>
              {failed === 'invalid'
                ? t('auth.invalid')
                : failed === 'deleted'
                  ? t('auth.deleted')
                  : t('common.errors.generic')}
            </ErrorBox>
          ) : null}
          <Button type="submit" loading={busy} className="mt-2">
            {busy ? t('auth.signingIn') : t('auth.submit')}
          </Button>
        </form>
      ) : (
        <Notice tone="warning">{t('auth.notConfigured')}</Notice>
      )}
      {isSignInConfigured() ? (
        <AuthSwitch question={t('auth.noAccount')} action={t('auth.createAccount')} to="/sign-up" />
      ) : null}
    </AuthFrame>
  )
}
