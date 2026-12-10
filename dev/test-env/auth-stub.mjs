// LOCAL TESTING ONLY. A minimal stand-in for Supabase Auth: password and refresh grants plus
// the discovery documents the API uses to validate tokens. Never deploy this.
import { createServer } from 'node:http'
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto'
import { readFileSync } from 'node:fs'

const ISSUER = 'http://auth:9999/auth/v1' // how the API container reaches this service
const users = JSON.parse(readFileSync(new URL('./users.json', import.meta.url)))
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: randomBytes(8).toString('hex'), use: 'sig', alg: 'RS256' }
const refreshTokens = new Map()
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')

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
    return send(200, { issuer: ISSUER, jwks_uri: `${ISSUER}/.well-known/jwks.json` })
  if (url.pathname === '/auth/v1/.well-known/jwks.json') return send(200, { keys: [jwk] })
  if (req.method !== 'POST' || url.pathname !== '/auth/v1/token') return send(404, { error: 'not found' })

  let raw = ''
  req.on('data', (chunk) => (raw += chunk))
  req.on('end', () => {
    let input
    try { input = JSON.parse(raw) } catch { return send(400, { error: 'invalid_request' }) }
    const user = url.searchParams.get('grant_type') === 'password'
      ? users.find((u) => u.email === input.email && u.password === input.password)
      : refreshTokens.get(input.refresh_token)
    return user ? send(200, issue(user)) : send(400, { error: 'invalid_grant' })
  })
}).listen(9999, () => console.log('auth stub on :9999'))
