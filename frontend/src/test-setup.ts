import '@testing-library/jest-dom/vitest'
import '@/i18n'
import { afterEach } from 'vitest'
import { useToasts } from '@/lib/toast'

afterEach(() => useToasts.setState({ toasts: [] }))

HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
  this.open = true
}

HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
  this.open = false
  this.dispatchEvent(new Event('close'))
}

window.matchMedia ??= () => ({ matches: false }) as MediaQueryList

globalThis.IntersectionObserver ??= class IntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof IntersectionObserver

globalThis.ResizeObserver ??= class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
