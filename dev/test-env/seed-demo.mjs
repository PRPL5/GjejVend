import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

const API = 'http://localhost:5185'
const AUTH = 'http://localhost:8999'
const users = JSON.parse(readFileSync(new URL('./users.json', import.meta.url)))
const byEmail = (email) => users.find((u) => u.email === email)

const LOTS = [
  { owner: 1, name: 'Parkingu Sheshi Nëna Terezë', hood: 'Qendra', address: 'Bulevardi Nëna Terezë', lat: 42.6608, lng: 21.161, type: 'Garage', capacity: 60, hourly: 1.5, daily: 9, hours: '24/7', fill: 0.92 },
  { owner: 1, name: 'Parkingu te Katedralja', hood: 'Qendra', address: 'Rruga Garibaldi', lat: 42.6577, lng: 21.1585, type: 'OutdoorLot', capacity: 25, hourly: 1, daily: 6, hours: 'day', fill: 0.4 },
  { owner: 1, name: 'Parkingu Dardania', hood: 'Dardania', address: 'Rruga Bill Clinton', lat: 42.652, lng: 21.153, type: 'OutdoorLot', capacity: 30, hourly: 0.8, daily: 5, hours: '24/7', fill: 0.2 },
  { owner: 1, name: 'Garazhi Ulpiana', hood: 'Ulpiana', address: 'Rruga Ilaz Agushi', lat: 42.6555, lng: 21.1735, type: 'Garage', capacity: 40, hourly: 1.2, daily: 7, hours: '24/7', fill: 1 },
  { owner: 1, name: 'Parkingu Sunny Hill', hood: 'Sunny Hill', address: 'Rruga Ahmet Krasniqi', lat: 42.645, lng: 21.169, type: 'OutdoorLot', capacity: 20, hourly: 0.7, daily: 4, hours: 'day', fill: 0.1 },
  { owner: 1, name: 'Parkingu Pejton', hood: 'Pejton', address: 'Rruga Fehmi Agani', lat: 42.6625, lng: 21.1525, type: 'Indoor', capacity: 35, hourly: 1.3, daily: 8, hours: '24/7', fill: 0.75 },
  { owner: 2, name: 'Oborri në Arbëri', hood: 'Arbëria', address: 'Rruga Ukshin Hoti', lat: 42.6665, lng: 21.1495, type: 'PrivateSpace', capacity: 6, hourly: 1, daily: 6, hours: 'weekdays', fill: 0.5 },
  { owner: 2, name: 'Parkingu Kalabria', hood: 'Kalabria', address: 'Rruga Bedri Pejani', lat: 42.64, lng: 21.145, type: 'OutdoorLot', capacity: 50, hourly: 0.6, daily: 4, hours: '24/7', fill: 0.3 },
  { owner: 2, name: 'Qendra Tregtare Bregu i Diellit', hood: 'Bregu i Diellit', address: 'Rruga Zenel Salihu', lat: 42.649, lng: 21.182, type: 'Commercial', capacity: 45, hourly: 1, daily: 6, hours: 'day', fill: 0.6 },
  { owner: 2, name: 'Garazhi Lakrishte', hood: 'Lakrishte', address: 'Rruga Agim Ramadani', lat: 42.654, lng: 21.144, type: 'Garage', capacity: 30, hourly: 1.1, daily: 7, hours: '24/7', fill: 0.85 },
  { owner: 2, name: 'Parkingu te Stacioni i Autobusëve', hood: 'Lakrishte', address: 'Rruga Lidhja e Pejës', lat: 42.6497, lng: 21.147, type: 'Commercial', capacity: 80, hourly: 0.5, daily: 3, hours: '24/7', fill: 0.15 },
  { owner: 2, name: 'Parkingu te QKUK', hood: 'Qendra', address: 'Rruga e Spitalit', lat: 42.6475, lng: 21.163, type: 'OutdoorLot', capacity: 40, hourly: 1, daily: 6, hours: '24/7', fill: 0.97 },
]

const AMENITIES = {
  Garage: ['covered', 'cctv', 'accessible', 'ev_charging', 'security'],
  Indoor: ['covered', 'cctv', 'accessible', 'lighting'],
  Commercial: ['cctv', 'accessible', 'lighting', 'security'],
  OutdoorLot: ['lighting', 'cctv'],
  PrivateSpace: ['lighting'],
}
const PHOTOS = { Garage: 'garage', Indoor: 'indoor', Commercial: 'outdoor', OutdoorLot: 'outdoor', PrivateSpace: 'street' }
const REVIEWS = [
  [5, 'Shumë i pastër dhe gjeta vend menjëherë.'],
  [4, 'Lokacion i mirë, pak ngushtë për të hyrë.'],
  [5, 'Rezervimi funksionoi pa problem, e rekomandoj.'],
  [3, 'Në rregull, por ndriçimi mund të jetë më i mirë.'],
  [4, 'Çmim i arsyeshëm për qendrën.'],
  [5, 'Stafi shumë i sjellshëm.'],
]

async function signIn(email) {
  const user = byEmail(email)
  if (!user) throw new Error(`${email} is missing, run node dev/test-env/seed.mjs first`)
  const res = await fetch(`${AUTH}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    body: JSON.stringify({ email: user.email, password: user.password }),
  })
  if (!res.ok) throw new Error(`sign-in failed for ${email}: ${res.status}`)
  const { access_token } = await res.json()
  return { user, call: client(access_token) }
}

function client(token) {
  return async (method, path, body, allow = []) => {
    const res = await fetch(`${API}${path}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    })
    const text = await res.text()
    if (!res.ok && !allow.includes(res.status)) throw new Error(`${method} ${path} ${res.status} ${text}`)
    return res.ok && text ? JSON.parse(text) : null
  }
}

function weekHours(kind) {
  const days = kind === 'weekdays' ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 7]
  const [opensAt, closesAt] = kind === '24/7' ? ['00:00', '00:00'] : kind === 'day' ? ['07:00', '23:00'] : ['08:00', '20:00']
  return days.map((weekday) => ({ weekday, opensAt, closesAt }))
}

async function createLot(owner, lot, known) {
  const created = await owner.call('POST', '/api/listings', {
    name: lot.name,
    description: `Parking në ${lot.hood}, ${lot.capacity} vende.`,
    addressLine: lot.address,
    neighbourhood: lot.hood,
    city: 'Prishtinë',
    latitude: lot.lat,
    longitude: lot.lng,
    parkingType: lot.type,
    inventoryMode: 'Capacity',
    totalCapacity: lot.capacity,
    arrivalInstructions: 'Hyrja nga rruga kryesore. Tregoni biletën me QR te roja.',
    accessInstructions: 'Kodi i portës dërgohet në biletë.',
    contactPhone: '+38344123456',
  })
  const id = created.id
  await owner.call('PUT', `/api/listings/${id}/hours`, weekHours(lot.hours))
  await owner.call('POST', `/api/listings/${id}/rates`, { hourlyRate: lot.hourly, dailyRate: lot.daily })
  await owner.call('PUT', `/api/listings/${id}/amenities`, (AMENITIES[lot.type] ?? []).filter((c) => known.has(c)))
  await owner.call('PUT', `/api/listings/${id}/vehicle-types`, lot.type === 'PrivateSpace' ? ['Car'] : [])
  for (const n of [1, 2]) {
    await owner.call('POST', `/api/listings/${id}/photos`, { storagePath: `${id}/${PHOTOS[lot.type]}-${n}.png` })
  }
  await owner.call('POST', `/api/listings/${id}/submit`, { documentPaths: [`${owner.user.id}/pronesia.pdf`] })
  console.log('created', lot.name)
  return id
}

async function ensureProvider(owner, name) {
  const mine = await owner.call('GET', '/api/providers/me', undefined, [404])
  if (!mine) {
    await owner.call('POST', '/api/providers', { providerType: 'Business', displayName: name, legalName: name, contactEmail: owner.user.email })
  }
}

const owners = { 1: await signIn('provider1@gjejvend.test'), 2: await signIn('provider2@gjejvend.test') }
const admin = await signIn('admin1@gjejvend.test')
await ensureProvider(owners[1], 'Parking Prishtina SH.P.K.')
await ensureProvider(owners[2], 'Arbër Parking')

const known = new Set((await (await fetch(`${API}/api/amenities`)).json()).map((a) => a.code))
const lots = []
for (const [key, owner] of Object.entries(owners)) {
  const { items: mine } = await owner.call('GET', '/api/listings/mine?pageSize=200')
  for (const lot of LOTS.filter((l) => String(l.owner) === key)) {
    const existing = mine.find((m) => m.name === lot.name)
    lots.push({ ...lot, id: existing?.id ?? (await createLot(owner, lot, known)) })
  }
}

const ids = new Set(lots.map((l) => l.id))
for (const request of (await admin.call('GET', '/api/admin/verifications?pageSize=200')).items) {
  if (request.targetType === 'lot' && ids.has(request.targetId)) {
    await admin.call('POST', `/api/admin/verifications/${request.id}/review`, { approve: true, notes: 'Dokumentet në rregull.' })
  }
}

for (const lot of lots) {
  await owners[lot.owner].call('PATCH', `/api/listings/${lot.id}/occupancy`, {
    offlineOccupied: Math.min(lot.capacity, Math.round(lot.capacity * lot.fill)),
  })
}

const customers = [byEmail('customer1@gjejvend.test'), byEmail('customer2@gjejvend.test')]
const plates = ['01-234-AB', '02-567-KS']
const now = Date.now()
const hour = 3600_000
const sql = [
  'BEGIN;',
  "DO $$ BEGIN IF EXISTS (SELECT 1 FROM public.bookings WHERE pricing_snapshot ? 'demo') THEN RAISE EXCEPTION 'demo_history_exists'; END IF; END $$;",
]
const payments = []
let n = 0
for (const lot of lots) {
  for (let i = 0; i < 6; i++, n++) {
    const customer = customers[n % 2]
    const daysAgo = i === 0 ? 0 : (n * 5) % 27 + 1
    const length = 1 + (n % 3)
    const end = new Date(now - daysAgo * 24 * hour - (2 + (n % 5)) * hour)
    end.setMinutes(0, 0, 0)
    const start = new Date(end.getTime() - length * hour)
    const amount = Math.min(lot.hourly * length, lot.daily).toFixed(2)
    const booking = randomUUID()
    const payment = randomUUID()
    sql.push(`INSERT INTO public.bookings (id, customer_id, location_id, vehicle_plate, vehicle_type, starts_at, ends_at, status, total_amount, currency, commission_rate, commission_amount, provider_amount, pricing_snapshot, checked_in_at, checked_out_at, created_at)
SELECT '${booking}', '${customer.id}', '${lot.id}', '${plates[n % 2]}', 'car', '${start.toISOString()}', '${end.toISOString()}', 'completed', ${amount}, 'EUR', r, round(${amount} * r, 2), ${amount} - round(${amount} * r, 2), '{"demo": true}', '${start.toISOString()}', '${end.toISOString()}', '${new Date(start.getTime() - 26 * hour).toISOString()}'
FROM (SELECT (value #>> '{}')::numeric AS r FROM public.platform_settings WHERE key = 'commission_rate') s;`)
    payments.push({ booking, payment, customer, lot, amount, paidAt: new Date(start.getTime() - 26 * hour).toISOString() })
    const lotIndex = lots.indexOf(lot)
    if ((i + lotIndex) % (2 + (lotIndex % 3)) !== 0) {
      const [rating, comment] = REVIEWS[(i * (lotIndex + 1) + lotIndex) % REVIEWS.length]
      sql.push(`INSERT INTO public.reviews (booking_id, customer_id, location_id, rating, comment, status, created_at) VALUES ('${booking}', '${customer.id}', '${lot.id}', ${rating}, '${comment}', 'published', '${new Date(end.getTime() + 2 * hour).toISOString()}');`)
    }
  }
}
sql.push('SET LOCAL session_replication_role = replica;')
for (const p of payments) {
  sql.push(`INSERT INTO public.payments (id, booking_id, customer_id, amount, currency, provider, provider_reference, status, paid_at, created_at) VALUES ('${p.payment}', '${p.booking}', '${p.customer.id}', ${p.amount}, 'EUR', 'fake', 'demo_${p.payment.slice(0, 8)}', 'succeeded', '${p.paidAt}', '${p.paidAt}');
INSERT INTO public.ledger_entries (entry_type, booking_id, payment_id, provider_id, amount, currency, created_at)
SELECT t.kind, b.id, '${p.payment}', l.provider_id, t.amount, 'EUR', '${p.paidAt}'
FROM public.bookings b JOIN public.parking_locations l ON l.id = b.location_id
CROSS JOIN LATERAL (VALUES ('charge', b.total_amount), ('commission', b.commission_amount), ('provider_earning', b.provider_amount)) AS t(kind, amount)
WHERE b.id = '${p.booking}';`)
}
sql.push('COMMIT;')

try {
  execFileSync('docker', ['compose', 'exec', '-T', 'db', 'psql', '-U', 'postgres', '-d', 'gjejvend', '-v', 'ON_ERROR_STOP=1', '-q'], {
    input: sql.join('\n'),
    stdio: ['pipe', 'inherit', 'pipe'],
  })
  console.log(`Added ${payments.length} past bookings with payments and reviews`)
} catch (error) {
  if (!String(error.stderr).includes('demo_history_exists')) throw new Error(String(error.stderr))
  console.log('Past bookings were already added')
}
console.log(`Demo data ready: ${lots.length} published lots`)
