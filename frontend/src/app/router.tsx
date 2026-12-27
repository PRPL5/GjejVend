import { createBrowserRouter } from 'react-router-dom'
import { AdminLayout } from '@/features/admin/AdminLayout'
import { AdminOverviewPage } from '@/features/admin/AdminOverviewPage'
import { AdminUsersPage } from '@/features/admin/AdminUsersPage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { SignInPage } from '@/features/auth/SignInPage'
import { SignUpPage } from '@/features/auth/SignUpPage'
import { HomePage } from '@/features/discover/HomePage'
import { LotPage } from '@/features/discover/LotPage'
import { MapPage } from '@/features/discover/MapPage'
import { NeighbourhoodPage } from '@/features/discover/NeighbourhoodPage'
import { OwnersPage } from '@/features/discover/OwnersPage'
import { ListingPage } from '@/features/listing/ListingPage'
import { LotEditPage } from '@/features/listing/LotEditPage'
import { MyLotsPage } from '@/features/listing/MyLotsPage'
import { TestCheckoutPage } from '@/features/payments/TestCheckoutPage'
import { RequireSession } from '@/features/booking/RequireSession'
import { ownerPage } from '@/features/owner/OwnerWorkspace'
import { ProfilePage } from '@/features/profile/ProfilePage'
import { CrashPage, NotFoundPage } from './FallbackPages'
import { AppShell } from './layouts/AppShell'
import { m2Routes, page } from './m2Routes'
import { m3AdminRoutes, m3Routes } from './m3Routes'

export const router = createBrowserRouter([
  { path: '/sign-in', element: <SignInPage />, errorElement: <CrashPage /> },
  { path: '/sign-up', element: <SignUpPage />, errorElement: <CrashPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage />, errorElement: <CrashPage /> },
  { path: '/reset-password', element: <ResetPasswordPage />, errorElement: <CrashPage /> },
  {
    element: <AppShell />,
    errorElement: <CrashPage />,
    children: [
      {
        errorElement: <CrashPage />,
        children: [
          { path: '/', element: <HomePage /> },
          { path: '/map', element: <MapPage /> },
          { path: '/parking/:locationId', element: <LotPage /> },
          { path: '/neighbourhood/:name', element: <NeighbourhoodPage /> },
          { path: '/owners', element: <OwnersPage /> },
          { path: '/owner/listings/new', element: page(<ListingPage />) },
          { path: '/owner/listings', element: ownerPage(<MyLotsPage />) },
          { path: '/owner/listings/:locationId', element: ownerPage(<LotEditPage />) },
          {
            path: '/fake-checkout/:reference',
            element: (
              <RequireSession standalone>
                <TestCheckoutPage />
              </RequireSession>
            ),
          },
          { path: '/me/profile', element: page(<ProfilePage />) },
          ...m2Routes,
          ...m3Routes,
          {
            path: '/admin',
            element: <AdminLayout />,
            children: [
              { index: true, element: <AdminOverviewPage /> },
              ...m3AdminRoutes,
              { path: '/admin/users', element: <AdminUsersPage /> },
            ],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
])
