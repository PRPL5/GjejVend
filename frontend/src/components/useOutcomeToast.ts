import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast, type ToastTone } from '@/lib/toast'

export type Outcomes = Record<string, { tone: ToastTone; message: string }>

export function useOutcomeToast(param: string, outcomes: Outcomes) {
  const [params, setParams] = useSearchParams()
  const outcome = outcomes[params.get(param) ?? '']

  useEffect(() => {
    if (!outcome) return
    toast[outcome.tone](outcome.message)
    setParams(
      (current) => {
        current.delete(param)
        return current
      },
      { replace: true },
    )
  })
}
