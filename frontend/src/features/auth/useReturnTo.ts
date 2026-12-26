import { useLocation } from 'react-router-dom'

export function useReturnTo(): string {
  const state = useLocation().state as { from?: string } | null
  return state?.from ?? '/'
}
