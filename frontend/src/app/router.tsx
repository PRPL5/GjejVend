import { createBrowserRouter } from 'react-router-dom'
import { SignInPage } from '@/features/auth/SignInPage'
import App from './App'
import { AppShell } from './layouts/AppShell'
import { m2Routes } from './m2Routes'
import { m3Routes } from './m3Routes'

export const router = createBrowserRouter([
  { path: '/sign-in', element: <SignInPage /> },
  {
    element: <AppShell />,
    children: [{ path: '/', element: <App /> }, ...m2Routes, ...m3Routes],
  },
])
