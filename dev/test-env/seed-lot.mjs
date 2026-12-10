// Creates one test lot for provider1 through the API and submits it for admin approval.
//   node dev/test-env/seed-lot.mjs     (after seed.mjs, with the test stack running)
import { readFileSync } from 'node:fs'

const users = JSON.parse(readFileSync(new URL('./users.json', import.meta.url)))
const user = users.find((u) => u.email === 'provider1@gjejvend.test')
const { access_token } = await (await fetch('http://localhost:8999/auth/v1/token?grant_type=password', {
  method: 'POST', body: JSON.stringify(user),
})).json()

async function call(method, path, body) {
  const res = await fetch(`http://localhost:5185${path}`, {
    method, body: body && JSON.stringify(body),
    headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' },
  })
  const text = await res.text()
  console.log(method, path, res.status, res.ok ? '' : text)
  if (!res.ok) process.exit(1)
  return text ? JSON.parse(text) : null
}

const mine = await (await fetch('http://localhost:5185/api/listings/mine', { headers: { Authorization: `Bearer ${access_token}` } })).json().catch(() => [])
if (!mine.length) await call('POST', '/api/providers', { providerType: 'Individual', displayName: 'Test Provider One', contactEmail: user.email })
const lot = mine[0] ?? await call('POST', '/api/listings', {
  name: 'Test Parking Qendra', description: 'Local test lot', addressLine: 'Sheshi Nena Tereze 1', city: 'Prishtina',
  latitude: 42.6629, longitude: 21.1655, parkingType: 'OutdoorLot', inventoryMode: 'Capacity', totalCapacity: 10,
})
await call('PUT', `/api/listings/${lot.id}/hours`, [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensAt: '00:00', closesAt: '23:59' })))
await call('POST', `/api/listings/${lot.id}/rates`, { hourlyRate: 1.5, dailyRate: 8 })
await call('POST', `/api/listings/${lot.id}/submit`, { documentPaths: [`${user.id}/ownership.pdf`] })
console.log('lot id', lot.id)
