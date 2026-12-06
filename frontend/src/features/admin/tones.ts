import type { Tone } from '@/components/Feedback'
import type { PayoutStatus, ReportStatus, VerificationStatus } from './api'

export const payoutTones: Record<string, Tone> = {
  Pending: 'warning',
  Processing: 'muted',
  Paid: 'available',
  Failed: 'danger',
} satisfies Record<PayoutStatus, Tone>

export const verificationTones: Record<string, Tone> = {
  Pending: 'warning',
  Approved: 'available',
  Rejected: 'danger',
} satisfies Record<VerificationStatus, Tone>

export const reportTones: Record<string, Tone> = {
  Open: 'warning',
  Reviewing: 'ink',
  Resolved: 'available',
  Dismissed: 'muted',
} satisfies Record<ReportStatus, Tone>

export const outcomeTones: Record<string, Tone> = {
  paid: 'available',
  skipped: 'muted',
  failed: 'danger',
}
