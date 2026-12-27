import { create } from 'zustand'

export type ToastTone = 'success' | 'warning' | 'error'
export type Toast = {
  id: string
  tone: ToastTone
  message: string
  action?: { label: string; run: () => void }
  sticky?: boolean
}

type Extras = Partial<Pick<Toast, 'id' | 'action' | 'sticky'>>

export const useToasts = create<{ toasts: Toast[] }>(() => ({ toasts: [] }))

const show =
  (tone: ToastTone) =>
  (message: string, { id = message, ...extras }: Extras = {}) =>
    useToasts.setState(({ toasts }) => ({
      toasts: [...toasts.filter((item) => item.id !== id), { id, tone, message, ...extras }],
    }))

export const toast = {
  success: show('success'),
  warning: show('warning'),
  error: show('error'),
  dismiss: (id: string) =>
    useToasts.setState(({ toasts }) => ({ toasts: toasts.filter((item) => item.id !== id) })),
}
