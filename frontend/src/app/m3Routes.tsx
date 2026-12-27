import type { ReactNode } from 'react'
import type { RouteObject } from 'react-router-dom'
import { AdminPayoutsPage } from '@/features/admin/AdminPayoutsPage'
import { AuditLogPage } from '@/features/admin/AuditLogPage'
import { CommissionSettingsPage } from '@/features/admin/CommissionSettingsPage'
import { ReportsQueuePage } from '@/features/admin/ReportsQueuePage'
import { VerificationQueuePage } from '@/features/admin/VerificationQueuePage'
import { InvoicesPage } from '@/features/booking/InvoicesPage'
import { PaymentPage } from '@/features/booking/PaymentPage'
import { ReceiptPage } from '@/features/booking/ReceiptPage'
import { RequireSession } from '@/features/booking/RequireSession'
import { OwnerDashboardPage } from '@/features/owner/OwnerDashboardPage'
import { ownerPage } from '@/features/owner/OwnerWorkspace'

const guarded = (page: ReactNode) => <RequireSession standalone>{page}</RequireSession>

export const m3Routes: RouteObject[] = [
  { path: '/bookings/:bookingId/pay', element: guarded(<PaymentPage />) },
  { path: '/me/invoices', element: guarded(<InvoicesPage />) },
  { path: '/bookings/:bookingId/receipt', element: guarded(<ReceiptPage />) },
  { path: '/owner', element: ownerPage(<OwnerDashboardPage />) },
]

export const m3AdminRoutes: RouteObject[] = [
  { path: '/admin/verifications', element: <VerificationQueuePage /> },
  { path: '/admin/reports', element: <ReportsQueuePage /> },
  { path: '/admin/settings', element: <CommissionSettingsPage /> },
  { path: '/admin/audit', element: <AuditLogPage /> },
  { path: '/admin/payouts', element: <AdminPayoutsPage /> },
]
