import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { ErrorBox } from '@/components/Feedback'
import { TextField } from '@/components/Field'
import { LanguageChoice } from '@/components/LanguageChoice'
import { Logo } from '@/components/Logo'
import { Button, Notice, PageHeader } from '@/components/ui'
import { isDeletedAccount, profileKeys, saveSignInLanguage } from '@/features/profile/profileApi'
import { isSignInConfigured, signIn, signOut } from './session'

export function SignInPage() {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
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
      navigate('/')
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
    <div className="grid min-h-dvh lg:grid-cols-2">
      <main className="flex min-h-dvh flex-col gap-10 px-4 pt-3 pb-10 sm:px-8">
        <Logo />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8">
          <PageHeader title={t('auth.title')} />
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
          <LanguageChoice />
        </div>
      </main>
      <aside className="sticky top-4 m-4 hidden h-[calc(100dvh-2rem)] flex-col justify-between rounded-card bg-ink p-12 lg:flex">
        <Logo inverted />
        <p className="max-w-[12ch] font-display text-7xl leading-[0.98] font-extrabold tracking-[-0.045em] text-balance text-surface">
          {t('auth.sideLine')}{' '}
          <span className="box-decoration-clone rounded-[0.18em] bg-lime px-[0.12em] text-lime-ink">
            {t('auth.sideMark')}
          </span>
        </p>
      </aside>
    </div>
  )
}
