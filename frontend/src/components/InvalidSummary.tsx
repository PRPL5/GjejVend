import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorBox } from './Feedback'

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

export function useInvalidFields() {
  const [count, setCount] = useState(0)
  const pending = useRef(0)

  const onInvalidCapture = (event: FormEvent<HTMLFormElement>) => {
    ;(event.target as Control).setAttribute('aria-invalid', 'true')
    pending.current += 1
    if (pending.current === 1)
      setTimeout(() => {
        setCount(pending.current)
        pending.current = 0
      })
  }

  const onInputCapture = (event: FormEvent<HTMLFormElement>) => {
    const control = event.target as Control
    if (control.getAttribute('aria-invalid') === 'true' && control.checkValidity()) {
      control.removeAttribute('aria-invalid')
      setCount((current) => Math.max(0, current - 1))
    }
  }

  return { count, reset: () => setCount(0), formProps: { onInvalidCapture, onInputCapture } }
}

export function InvalidSummary({ count }: { count: number }) {
  const { t } = useTranslation()
  if (count === 0) return null
  return <ErrorBox>{t('common.invalidFields', { count })}</ErrorBox>
}
