// Seeds test users (two per role) into the LOCAL Docker database. Run from the repo root:
//   node dev/test-env/seed.mjs
// Passwords are generated once into users.json (gitignored).
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes, randomUUID } from 'node:crypto'

const file = new URL('./users.json', import.meta.url)
if (!existsSync(file)) {
  const users = ['customer', 'provider', 'admin'].flatMap((role) =>
    [1, 2].map((n) => ({
      id: randomUUID(), role, email: `${role}${n}@gjejvend.test`,
      password: `Test-${randomBytes(6).toString('base64url')}`,
      firstName: `${role[0].toUpperCase()}${role.slice(1)}`, lastName: `Test ${n}`,
    })))
  writeFileSync(file, JSON.stringify(users, null, 2))
}
const users = JSON.parse(readFileSync(file))

// The auth.users trigger creates the profile and the customer role.
const sql = users.map((u) => `
INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES ('${u.id}', '${u.email}', '${JSON.stringify({ first_name: u.firstName, last_name: u.lastName })}')
ON CONFLICT (id) DO NOTHING;
${u.role === 'customer' ? '' : `INSERT INTO public.user_roles (user_id, role) VALUES ('${u.id}', '${u.role}') ON CONFLICT DO NOTHING;`}`).join('\n')

execFileSync('docker', ['compose', 'exec', '-T', 'db', 'psql', '-U', 'postgres', '-d', 'gjejvend', '-v', 'ON_ERROR_STOP=1', '-q'],
  { input: sql, stdio: ['pipe', 'inherit', 'inherit'] })
console.log(`Seeded ${users.length} users: ${users.map((u) => u.email).join(', ')}`)
