import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { FieldError, TextField } from '@/components/Field'
import { Button, buttonClass } from '@/components/ui'
import { toast } from '@/lib/toast'
import { AuthFrame } from './AuthFrame'
import { changePassword, signOut } from './session'
import { MIN_PASSWORD_LENGTH } from './SignUpPage'

type Refusal = 'same' | 'weak'

export function ResetPasswordPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { hash, pathname } = useLocation()
  const [recoveryToken, setRecoveryToken] = useState(() =>
    new URLSearchParams(hash.slice(1)).get('access_token'),
  )
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [refused, setRefused] = useState<Refusal | null>(null)

  useEffect(() => {
    if (hash) navigate(pathname, { replace: true })
  }, [hash, pathname, navigate])

  async function submit(event: FormEvent, token: string) {
    event.preventDefault()
    setBusy(true)
    setRefused(null)
    try {
      await changePassword(token, password)
      signOut()
      toast.success(t('auth.reset.done'))
      navigate('/sign-in', { replace: true })
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      if (message === 'expired') setRecoveryToken(null)
      else if (message === 'same' || message === 'weak') setRefused(message)
      else toast.error(t('common.errors.generic'))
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
          {refused ? (
            <FieldError>
              {t(refused === 'same' ? 'auth.reset.same' : 'auth.signUp.errors.weak')}
            </FieldError>
          ) : null}
          <Button type="submit" loading={busy} className="mt-2">
            {t('auth.reset.submit')}
          </Button>
        </form>
      ) : (
        <>
          <p className="text-ink-2">{t('auth.reset.expired')}</p>
          <Link to="/forgot-password" className={buttonClass('primary')}>
            {t('auth.reset.again')}
          </Link>
        </>
      )}
    </AuthFrame>
  )
}
