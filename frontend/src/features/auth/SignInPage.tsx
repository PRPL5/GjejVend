import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { TextField } from '@/components/Field'
import { Button } from '@/components/ui'
import { blockedAccount, profileKeys, saveSignInLanguage } from '@/features/profile/profileApi'
import { toast } from '@/lib/toast'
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

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      await signIn(email.trim(), password)
      const profile = await saveSignInLanguage(i18n.language)
      if (profile) queryClient.setQueryData(profileKeys.profile, profile)
      else queryClient.removeQueries({ queryKey: profileKeys.profile })
      navigate(returnTo, { replace: true })
    } catch (error) {
      const blocked = blockedAccount(error)
      if (blocked) {
        signOut()
        toast.error(t(`auth.${blocked}`))
        return
      }
      const invalid = error instanceof Error && error.message === 'invalid'
      toast.error(t(invalid ? 'auth.invalid' : 'common.errors.generic'))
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
          <Link
            to="/forgot-password"
            className="-my-2 inline-flex min-h-11 items-center self-start text-sm font-semibold text-ink underline underline-offset-4"
          >
            {t('auth.forgot.link')}
          </Link>
          <Button type="submit" loading={busy} className="mt-2">
            {busy ? t('auth.signingIn') : t('auth.submit')}
          </Button>
        </form>
      ) : (
        <p className="text-ink-2">{t('auth.notConfigured')}</p>
      )}
      {isSignInConfigured() ? (
        <AuthSwitch question={t('auth.noAccount')} action={t('auth.createAccount')} to="/sign-up" />
      ) : null}
    </AuthFrame>
  )
}
