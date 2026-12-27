import { create } from 'zustand'
import { setAccessTokenProvider } from '@/lib/auth'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env'

export interface Session {
  accessToken: string
  refreshToken: string
  expiresAt: number
  email: string
}

interface SessionState {
  session: Session | null
  setSession: (session: Session | null) => void
}

const STORAGE_KEY = 'gjejvend.session'
const REFRESH_MARGIN_SECONDS = 60

function load(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

function persist(session: Session | null): void {
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    return
  }
}

export const useSession = create<SessionState>((set) => ({
  session: load(),
  setSession: (session) => {
    persist(session)
    set({ session })
  },
}))

export const isSignInConfigured = (): boolean => SUPABASE_URL !== '' && SUPABASE_ANON_KEY !== ''

interface TokenResponse {
  access_token: string
  refresh_token: string
  expires_in: number
  user?: { email?: string }
}

interface AuthError {
  error_code?: string
  code?: string | number
  msg?: string
}

const errorCode = (body: AuthError): string =>
  body.error_code ?? (typeof body.code === 'string' ? body.code : '')

function authRequest(method: 'POST' | 'PUT', path: string, body: unknown, accessToken?: string): Promise<Response> {
  return fetch(`${SUPABASE_URL.replace(/\/$/, '')}/auth/v1/${path}`, {
    method,
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(body),
  })
}

async function requestToken(grantType: 'password' | 'refresh_token', body: Record<string, string>): Promise<TokenResponse> {
  const response = await authRequest('POST', `token?grant_type=${grantType}`, body)
  if (!response.ok) throw new Error(response.status === 400 || response.status === 401 ? 'invalid' : `HTTP ${response.status}`)
  return (await response.json()) as TokenResponse
}

function toSession(token: TokenResponse, fallbackEmail: string): Session {
  return {
    accessToken: token.access_token,
    refreshToken: token.refresh_token,
    expiresAt: Math.floor(Date.now() / 1000) + token.expires_in,
    email: token.user?.email ?? fallbackEmail,
  }
}

export async function signIn(email: string, password: string): Promise<void> {
  const token = await requestToken('password', { email, password })
  useSession.getState().setSession(toSession(token, email))
}

export interface SignUpInput {
  firstName: string
  lastName: string
  email: string
  password: string
}

export type SignUpResult = 'signedIn' | 'confirmEmail'

export async function signUp(input: SignUpInput): Promise<SignUpResult> {
  const response = await authRequest('POST', 'signup', {
    email: input.email,
    password: input.password,
    data: { first_name: input.firstName, last_name: input.lastName },
  })
  const body = (await response.json().catch(() => ({}))) as Partial<TokenResponse> & AuthError
  if (!response.ok) {
    const code = errorCode(body)
    if (
      code === 'user_already_exists' ||
      code === 'email_exists' ||
      /already registered/i.test(body.msg ?? '')
    )
      throw new Error('exists')
    if (code === 'weak_password') throw new Error('weak')
    throw new Error(`HTTP ${response.status}`)
  }
  if (!body.access_token) return 'confirmEmail'
  useSession.getState().setSession(toSession(body as TokenResponse, input.email))
  return 'signedIn'
}

export async function requestPasswordReset(email: string): Promise<void> {
  const redirectTo = encodeURIComponent(`${window.location.origin}/reset-password`)
  const response = await authRequest('POST', `recover?redirect_to=${redirectTo}`, { email })
  if (!response.ok) throw new Error(response.status === 429 ? 'wait' : `HTTP ${response.status}`)
}

export async function changePassword(recoveryToken: string, password: string): Promise<void> {
  const response = await authRequest('PUT', 'user', { password }, recoveryToken)
  if (response.ok) return
  if (response.status === 401 || response.status === 403) throw new Error('expired')
  const code = errorCode((await response.json().catch(() => ({}))) as AuthError)
  if (code === 'same_password') throw new Error('same')
  if (code === 'weak_password') throw new Error('weak')
  throw new Error(`HTTP ${response.status}`)
}

export function signOut(): void {
  useSession.getState().setSession(null)
}

export async function getValidToken(now: () => number = () => Date.now() / 1000): Promise<string | null> {
  const { session, setSession } = useSession.getState()
  if (!session) return null
  if (session.expiresAt - now() > REFRESH_MARGIN_SECONDS) return session.accessToken

  try {
    const token = await requestToken('refresh_token', { refresh_token: session.refreshToken })
    const refreshed = toSession(token, session.email)
    setSession(refreshed)
    return refreshed.accessToken
  } catch (error) {
    if (error instanceof Error && error.message === 'invalid') setSession(null)
    return null
  }
}

export function registerSessionTokenProvider(): void {
  setAccessTokenProvider(() => getValidToken())
}
