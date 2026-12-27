import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { generateKeyPairSync, randomBytes, randomUUID, sign } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const ISSUER = 'http://localhost:8999/auth/v1'
const SITE_URL = 'http://localhost:5173'
const RECOVERY_MINUTES = 60
const usersFile = new URL('./users.json', import.meta.url)
const users = JSON.parse(readFileSync(usersFile))
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: randomBytes(8).toString('hex'), use: 'sig', alg: 'RS256' }
const refreshTokens = new Map()
const accessTokens = new Map()
const recoveryTokens = new Map()
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
const sameEmail = (a, b) => typeof a === 'string' && typeof b === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase()

function insertAuthUser(user) {
  const sql = `INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES (:'id', :'email', jsonb_build_object('first_name', :'first', 'last_name', :'last'));`
  return new Promise((resolve, reject) => {
    const child = execFile('psql', ['-v', 'ON_ERROR_STOP=1', '-q',
      '-v', `id=${user.id}`, '-v', `email=${user.email}`, '-v', `first=${user.firstName}`, '-v', `last=${user.lastName}`],
      (error, _out, stderr) => (error ? reject(new Error(stderr || error.message)) : resolve()))
    child.stdin.end(sql)
  })
}

async function signUp(input) {
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return [400, { code: 400, error_code: 'validation_failed', msg: 'Unable to validate email address: invalid format' }]
  if (typeof input.password !== 'string' || input.password.length < 6)
    return [422, { code: 422, error_code: 'weak_password', msg: 'Password should be at least 6 characters.' }]
  if (users.some((u) => sameEmail(u.email, email)))
    return [422, { code: 422, error_code: 'user_already_exists', msg: 'User already registered' }]
  const user = {
    id: randomUUID(), role: 'customer', email, password: input.password,
    firstName: String(input.data?.first_name ?? '').slice(0, 80), lastName: String(input.data?.last_name ?? '').slice(0, 80),
  }
  await insertAuthUser(user)
  users.push(user)
  saveUsers()
  return [200, issue(user)]
}

const saveUsers = () => writeFileSync(usersFile, JSON.stringify(users, null, 2))

async function recover(input, redirectTo) {
  const user = users.find((u) => sameEmail(u.email, input.email))
  if (!user) return [200, {}]
  const token = randomBytes(24).toString('base64url')
  recoveryTokens.set(token, { user, expiresAt: Date.now() + RECOVERY_MINUTES * 60_000 })
  const target = redirectTo?.startsWith(`${SITE_URL}/`) ? redirectTo : SITE_URL
  const link = `${ISSUER}/verify?${new URLSearchParams({ token, type: 'recovery', redirect_to: target })}`
  const sent = await fetch('http://mailpit:8025/api/v1/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      From: { Email: 'no-reply@gjejvend.test' }, To: [{ Email: user.email }],
      Subject: 'Reset your password', Text: link, HTML: `<a href="${link.replaceAll('&', '&amp;')}">Reset password</a>`,
    }),
  })
  if (!sent.ok) throw new Error(`mailpit answered ${sent.status}`)
  return [200, {}]
}

function verifyLink(params) {
  const token = params.get('token')
  const recovery = recoveryTokens.get(token)
  recoveryTokens.delete(token)
  const result = recovery && recovery.expiresAt > Date.now()
    ? { ...issue(recovery.user), user: undefined, type: 'recovery' }
    : { error: 'access_denied', error_code: 'otp_expired', error_description: 'Email link is invalid or has expired' }
  const target = params.get('redirect_to')?.startsWith(`${SITE_URL}/`) ? params.get('redirect_to') : SITE_URL
  return `${target}#${new URLSearchParams(Object.entries(result).filter(([, value]) => value !== undefined))}`
}

function updateUser(input, authorization) {
  const user = accessTokens.get(authorization?.replace('Bearer ', ''))
  if (!user) return [403, { code: 403, error_code: 'bad_jwt', msg: 'invalid JWT' }]
  if (typeof input.password !== 'string' || input.password.length < 6)
    return [422, { code: 422, error_code: 'weak_password', msg: 'Password should be at least 6 characters.' }]
  if (input.password === user.password)
    return [422, { code: 422, error_code: 'same_password', msg: 'New password should be different from the old password.' }]
  user.password = input.password
  saveUsers()
  return [200, { id: user.id, email: user.email }]
}

function issue(user) {
  const now = Math.floor(Date.now() / 1000)
  const body = `${b64({ alg: 'RS256', typ: 'JWT', kid: jwk.kid })}.${b64({
    iss: ISSUER, sub: user.id, aud: 'authenticated', role: 'authenticated', email: user.email, iat: now, exp: now + 3600,
  })}`
  const refresh = randomBytes(24).toString('base64url')
  refreshTokens.set(refresh, user)
  const access = `${body}.${sign('sha256', Buffer.from(body), privateKey).toString('base64url')}`
  accessTokens.set(access, user)
  return {
    access_token: access,
    refresh_token: refresh, expires_in: 3600, token_type: 'bearer', user: { id: user.id, email: user.email },
  }
}

createServer((req, res) => {
  const url = new URL(req.url, 'http://x')
  const send = (status, body) => {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': 'http://localhost:5173',
      'Access-Control-Allow-Methods': 'POST, PUT',
      'Access-Control-Allow-Headers': 'apikey, content-type, authorization',
    })
    res.end(body ? JSON.stringify(body) : '')
  }
  if (req.method === 'OPTIONS') return send(204)
  if (url.pathname === '/auth/v1/.well-known/openid-configuration')
    return send(200, { issuer: ISSUER, jwks_uri: `http://${req.headers.host}/auth/v1/.well-known/jwks.json` })
  if (url.pathname === '/auth/v1/.well-known/jwks.json') return send(200, { keys: [jwk] })
  const photo = url.pathname.match(/^\/storage\/v1\/object\/public\/parking-photos\/[^/]+\/([a-z]+)-\d+\.\w+$/)
  const photoFile = photo && new URL(`./photos/${photo[1]}.svg`, import.meta.url)
  if (photoFile && existsSync(photoFile)) {
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'max-age=3600' })
    return res.end(readFileSync(photoFile))
  }
  const path = url.pathname
  if (req.method === 'GET' && path === '/auth/v1/verify') {
    res.writeHead(303, { Location: verifyLink(url.searchParams) })
    return res.end()
  }
  const endpoint = `${req.method} ${path}`
  if (!['POST /auth/v1/token', 'POST /auth/v1/signup', 'POST /auth/v1/recover', 'PUT /auth/v1/user'].includes(endpoint))
    return send(404, { error: 'not found' })

  let raw = ''
  req.on('data', (chunk) => (raw += chunk))
  req.on('end', () => {
    let input
    try { input = JSON.parse(raw) } catch { return send(400, { error: 'invalid_request' }) }
    if (path === '/auth/v1/signup') {
      return signUp(input).then(([status, body]) => send(status, body), (error) => {
        console.error('signup failed', error.message)
        send(500, { code: 500, msg: 'Database error saving new user' })
      })
    }
    if (path === '/auth/v1/recover') {
      return recover(input, url.searchParams.get('redirect_to')).then(([status, body]) => send(status, body), (error) => {
        console.error('recovery failed', error.message)
        send(500, { code: 500, msg: 'Error sending recovery email' })
      })
    }
    if (path === '/auth/v1/user') return send(...updateUser(input, req.headers.authorization))
    const user = url.searchParams.get('grant_type') === 'password'
      ? users.find((u) => sameEmail(u.email, input.email) && u.password === input.password)
      : refreshTokens.get(input.refresh_token)
    return user ? send(200, issue(user)) : send(400, { error: 'invalid_grant' })
  })
}).listen(9999, () => console.log('auth stub on :9999'))
