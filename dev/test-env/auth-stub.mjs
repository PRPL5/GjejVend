import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { generateKeyPairSync, randomBytes, randomUUID, sign } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const ISSUER = 'http://localhost:8999/auth/v1'
const usersFile = new URL('./users.json', import.meta.url)
const users = JSON.parse(readFileSync(usersFile))
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: randomBytes(8).toString('hex'), use: 'sig', alg: 'RS256' }
const refreshTokens = new Map()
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
  writeFileSync(usersFile, JSON.stringify(users, null, 2))
  return [200, issue(user)]
}

function issue(user) {
  const now = Math.floor(Date.now() / 1000)
  const body = `${b64({ alg: 'RS256', typ: 'JWT', kid: jwk.kid })}.${b64({
    iss: ISSUER, sub: user.id, aud: 'authenticated', role: 'authenticated', email: user.email, iat: now, exp: now + 3600,
  })}`
  const refresh = randomBytes(24).toString('base64url')
  refreshTokens.set(refresh, user)
  return {
    access_token: `${body}.${sign('sha256', Buffer.from(body), privateKey).toString('base64url')}`,
    refresh_token: refresh, expires_in: 3600, token_type: 'bearer', user: { id: user.id, email: user.email },
  }
}

createServer((req, res) => {
  const url = new URL(req.url, 'http://x')
  const send = (status, body) => {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': 'http://localhost:5173',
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
  if (req.method !== 'POST' || (path !== '/auth/v1/token' && path !== '/auth/v1/signup')) return send(404, { error: 'not found' })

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
    const user = url.searchParams.get('grant_type') === 'password'
      ? users.find((u) => sameEmail(u.email, input.email) && u.password === input.password)
      : refreshTokens.get(input.refresh_token)
    return user ? send(200, issue(user)) : send(400, { error: 'invalid_grant' })
  })
}).listen(9999, () => console.log('auth stub on :9999'))
