import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ErrorBox } from '@/components/Feedback'
import { TextField } from '@/components/Field'
import { Button, buttonClass, Notice } from '@/components/ui'
import { AuthFrame } from './AuthFrame'
import { changePassword, signOut } from './session'
import { MIN_PASSWORD_LENGTH } from './SignUpPage'

type Failure = 'same' | 'weak' | 'other'

export function ResetPasswordPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { hash, pathname } = useLocation()
  const [recoveryToken, setRecoveryToken] = useState(() =>
    new URLSearchParams(hash.slice(1)).get('access_token'),
  )
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<Failure | null>(null)

  useEffect(() => {
    if (hash) navigate(pathname, { replace: true })
  }, [hash, pathname, navigate])

  async function submit(event: FormEvent, token: string) {
    event.preventDefault()
    setBusy(true)
    setFailed(null)
    try {
      await changePassword(token, password)
      signOut()
      navigate('/sign-in', { replace: true, state: { passwordChanged: true } })
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      if (message === 'expired') setRecoveryToken(null)
      else setFailed(message === 'same' || message === 'weak' ? message : 'other')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthFrame title={t('auth.reset.title')}>
      {recoveryToken ? (
        <form
          onSubmit={(event) => void submit(event, recoveryToken)}
          className="flex flex-col gap-4"
        >
          <TextField
            label={t('auth.reset.password')}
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
          {failed ? (
            <ErrorBox>
              {failed === 'same'
                ? t('auth.reset.same')
                : failed === 'weak'
                  ? t('auth.signUp.errors.weak')
                  : t('common.errors.generic')}
            </ErrorBox>
          ) : null}
          <Button type="submit" loading={busy} className="mt-2">
            {t('auth.reset.submit')}
          </Button>
        </form>
      ) : (
        <>
          <Notice tone="warning">{t('auth.reset.expired')}</Notice>
          <Link to="/forgot-password" className={buttonClass('primary')}>
            {t('auth.reset.again')}
          </Link>
        </>
      )}
    </AuthFrame>
  )
}
