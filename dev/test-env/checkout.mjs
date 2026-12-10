// Books the test lot as customer1 and prints a Stripe test checkout link.
//   node dev/test-env/checkout.mjs
import { readFileSync } from 'node:fs'

const users = JSON.parse(readFileSync(new URL('./users.json', import.meta.url)))
const user = users.find((u) => u.email === 'customer1@gjejvend.test')
const { access_token } = await (await fetch('http://localhost:8999/auth/v1/token?grant_type=password', {
  method: 'POST', body: JSON.stringify(user),
})).json()

async function call(method, path, body) {
  const res = await fetch(`http://localhost:5185${path}`, {
    method, body: body && JSON.stringify(body),
    headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' },
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${method} ${path} ${res.status} ${text}`)
  return JSON.parse(text)
}

const [lot] = await (await fetch('http://localhost:5185/api/search?lat=42.6629&lng=21.1655')).json()
  .then((r) => (Array.isArray(r) ? r : r.items))
const start = new Date(Date.now() + 26 * 3600_000)
start.setMinutes(0, 0, 0)
const booking = await call('POST', '/bookings', {
  locationId: lot.locationId, startsAt: start.toISOString(),
  endsAt: new Date(start.getTime() + 2 * 3600_000).toISOString(), vehiclePlate: '01-123-AB', vehicleType: 'Car',
})
const pay = await call('POST', `/api/payments/bookings/${booking.id}/pay`)
console.log('booking', booking.id)
console.log(pay.checkoutUrl)
