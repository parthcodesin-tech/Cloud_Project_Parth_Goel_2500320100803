import { test, after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeApp, settings } from '../app.js'
import { openStore } from '../storage.js'

let server, db, base
const dir = mkdtempSync(join(tmpdir(), 'rackpilot-'))
const tokens = {}
const config = settings({})
const localPasswords = config.passwords
before(async () => {
  db = await openStore(null, dir)
  const app = await makeApp(db, config)
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve)
  })
  base = 'http://127.0.0.1:' + server.address().port
  for (const username of ['operator', 'evaluator', 'cse', 'ai']) {
    const result = await call('/api/login', '', { username, password: localPasswords[username] })
    tokens[username] = result.token
  }
})
after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve))
  await db?.close()
  rmSync(dir, { recursive: true, force: true })
})
async function call(path, user = '', body, status = 200) {
  const r = await fetch(base + path, {
    method: path.startsWith('/api/vms/') ? 'PATCH' : body ? 'POST' : 'GET',
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer ' + (tokens[user] || ''),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await r.json()
  assert.equal(r.status, status, JSON.stringify(data).slice(0, 130))
  return data
}
const get = (user) => call('/api/state', user)
const create = {
  type: 'create',
  tenant: 'CSE Department',
  os: 'Debian',
  name: 'app',
  cpu: 2,
  ram: 4,
}
test('Public health check verifies storage', async () => {
  assert.equal((await call('/health')).status, 'ok')
})
test('Production fails closed without a database and private credentials', () => {
  assert.throws(() => settings({ NODE_ENV: 'production' }))
  assert.throws(() =>
    settings({
      RENDER: 'true',
      JWT_SECRET: 'a'.repeat(40),
      MONGODB_URI: 'uri',
      OPERATOR_PASSWORD: localPasswords.operator,
    }),
  )
})
test('Requests with no valid login are rejected', async () => {
  await call('/api/state', '', null, 401)
  await call('/api/login', '', { username: 'operator', password: 'incorrect' }, 401)
})
test('Evaluator reset is isolated from the main workspace', async () => {
  const evaluation = await get('evaluator')
  assert.equal(evaluation.state.vms.length, 12)
  await call('/api/actions', 'evaluator', { revision: 0, command: { type: 'reset' } })
  await call('/api/actions', 'operator', { revision: 0, command: { type: 'reset' } }, 403)
  assert.equal((await get('operator')).state.vms.length, 0)
})
test('Two allocations at the same revision produce exactly one write', async () => {
  const replies = await Promise.all(
    [1, 2].map((i) =>
      fetch(base + '/api/actions', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tokens.cse },
        body: JSON.stringify({ revision: 0, command: { ...create, name: 'app' + i } }),
      }),
    ),
  )
  assert.deepEqual(replies.map((r) => r.status).sort(), [200, 409])
  const reopened = await openStore(null, dir)
  assert.equal((await reopened.read('main')).vms.length, 1)
})
test('Tenant filtering covers VM data, events and write requests', async () => {
  const { state } = await get('ai')
  assert.deepEqual(state.tenants, ['AI Lab'])
  assert.equal(state.events.length, 0)
  assert.equal(state.vms.length, 0)
  await call(
    '/api/actions',
    'ai',
    { revision: state.revision, command: { type: 'terminate', id: 'vm-1' } },
    404,
  )
  await call('/api/actions', 'ai', { revision: state.revision, command: create }, 403)
  await call(
    '/api/actions',
    'cse',
    { revision: state.revision, command: { type: 'fail', host: '01' } },
    403,
  )
  assert.equal((await get('cse')).state.events.length, 1)
})
test('Health identifies the roll, problem number and genuine build state', async () => {
  const h = await call('/health')
  assert.equal(h.roll_no, '2500320100803')
  assert.equal(h.problem, 1)
  assert.ok(h.commit && h.commit === config.commit)
})
test('Host dashboard is admin-only and contains both types of capacity', async () => {
  await call('/api/hosts', 'cse', undefined, 403)
  const { hosts } = await call('/api/hosts', 'operator')
  assert.equal(hosts.length, 4)
  assert.deepEqual([hosts[0].physicalCores, hosts[0].cpu, hosts[0].ram], [16, 24, 32])
  assert.equal(hosts[0].free.cpu, 22)
})
test('REST VM creation, stop, start, migration and termination all use the same state', async () => {
  const { vm } = await call(
    '/api/vms',
    'ai',
    { name: 'lab', image: 'Ubuntu', vcpu: 3, ramGB: 6 },
    201,
  )
  const path = '/api/vms/' + vm.id
  assert.equal(vm.price, 12)
  await call(path, 'cse', { action: 'stop' }, 404)
  assert.equal((await call(path, 'ai', { action: 'stop' })).vm.status, 'Stopped')
  await call(path, 'operator', { action: 'migrate', host: '02' }, 400)
  assert.equal((await call(path, 'ai', { action: 'start' })).vm.status, 'Running')
  await call(path, 'ai', { action: 'migrate', host: '02' }, 403)
  assert.equal((await call(path, 'operator', { action: 'migrate', host: '02' })).vm.host, '02')
  assert.equal((await call(path, 'operator', { action: 'terminate' })).vm.status, 'Terminated')
})
test('Bills are scoped by tenant even for a direct URL request', async () => {
  const path = '/api/tenants/AI%20Lab/bill'
  await call(path, 'cse', undefined, 403)
  const bill = await call(path, 'ai')
  assert.equal(bill.items.length, 1)
  assert.equal(bill.items[0].status, 'Terminated')
  assert.ok(bill.items.every((v) => v.tenant === 'AI Lab'))
  assert.equal((await call(path, 'operator')).currency, 'INR')
})
test('Manual host overrides and made-up actions are rejected by REST', async () => {
  await call('/api/vms', 'operator', { ...create, host: '02' }, 400)
  await call('/api/vms/vm-1', 'operator', { action: 'fail' }, 400)
})
