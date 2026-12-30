import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  apply,
  initial,
  hour,
  invoice,
  inventory,
  replay,
  forecast,
  optimise,
  place,
  heatmap,
  members,
} from '../services/engine.js'

const request = {
  type: 'create',
  name: 'web',
  cpu: 2,
  ram: 4,
  tenant: 'CSE Department',
  os: 'Ubuntu',
}
const fresh = () => initial(false, 0)
const sample = () => initial(true, 26 * hour)
const create = (s, params = {}, t = 0) => apply(s, { ...request, ...params }, t * hour)
const action = (s, type, t, extra = {}) => apply(s, { id: 'vm-1', type, ...extra }, t * hour)
const full = { cpu: 24, ram: 32 }

test('Four 16-core hosts supply 96 vCPU with 128 GB of physical RAM', () => {
  const s = fresh()
  assert.equal(s.hosts.length, 4)
  assert.equal(s.profile.overcommit, 1.5)
  for (const h of s.hosts) assert.deepEqual([h.physicalCores, h.cpu, h.ram], [16, 24, 32])
  assert.equal(s.policy, 'Best fit')
  assert.equal(s.profile.images.length >= 4, true)
  assert.equal(sample().vms.length, 12)
})
test('Best fit packs tightly, First fit follows host order, tenants cannot switch', () => {
  const s = create(fresh(), { cpu: 6, ram: 6 })
  create(s, { name: 'big', cpu: 21, ram: 18 })
  assert.equal(place(s, request), '02')
  assert.throws(() => apply(s, { type: 'policy', policy: 'First fit' }, 0, 'AI Lab'), /Operator/)
  action(s, 'policy', 0, { policy: 'First fit' })
  assert.equal(place(s, request), '01')
  assert.throws(() => create(s, { name: 'x', host: '02' }), /automatic/)
})
test('24 vCPU and 32 GB fit, 25 cores or 33 GB cannot fit', () => {
  const s = create(fresh(), full)
  assert.deepEqual(inventory(s)[0].free, { cpu: 0, ram: 0 })
  assert.throws(() => create(fresh(), { cpu: 25 }), /No host has 25 free vCPU/)
  assert.throws(() => create(fresh(), { ram: 33 }), /No host has 33 GB free RAM/)
})
test('CPU on one host cannot be combined with memory on another', () => {
  const s = fresh()
  for (let i = 1; i <= 4; i++)
    create(s, { name: 'a' + i, cpu: i < 3 ? 22 : 3, ram: i < 3 ? 3 : 30 })
  assert.throws(() => create(s, { cpu: 4, ram: 4 }), /No single online host has both/)
})
test('Refuses invalid sizes, unknown image, and same-tenant duplicate name', () => {
  for (const cpu of [0, -2, 1.2, '4', null, NaN, Infinity])
    assert.throws(() => create(fresh(), { cpu }))
  assert.throws(() => create(fresh(), { os: 'invented' }))
  const s = create(fresh())
  assert.throws(() => create(s, { name: 'WEB' }))
  create(s, { tenant: 'AI Lab' })
  assert.equal(s.vms.length, 2)
})
test('Stop returns all resources but keeps its host, and start prefers it', () => {
  const s = create(fresh(), full)
  action(s, 'stop', 1)
  assert.deepEqual(inventory(s)[0].free, full)
  assert.equal(s.vms[0].host, '01')
  assert.throws(() => action(s, 'stop', 2))
  action(s, 'start', 3)
  assert.equal(s.vms[0].host, '01')
})
test('When a stopped VM loses its slot, start logs automatic relocation', () => {
  const s = create(fresh())
  action(s, 'stop', 1)
  create(s, { name: 'large', ...full }, 2)
  action(s, 'start', 3)
  assert.equal(s.vms[0].host, '02')
  assert.deepEqual(
    s.events.slice(-2).map((e) => e.type),
    ['move', 'start'],
  )
  assert.equal(invoice(s, 4 * hour)[0].cost, 16)
})
test('Failed restart is atomic and identifies the RAM shortage', () => {
  const s = create(fresh(), { ram: 12 })
  action(s, 'stop', 1)
  for (let i = 1; i <= 4; i++) create(s, { name: 'big' + i, ...full }, 1)
  const before = structuredClone(s)
  assert.throws(() => action(s, 'start', 2), /No host has 12 GB free RAM/)
  assert.deepEqual(s, before)
})
test('Only admins move running VMs to a different online host', () => {
  const s = create(fresh())
  const move = { type: 'move', id: 'vm-1', host: '02' }
  assert.throws(() => apply(s, move, 1, 'CSE Department'), /Operator/)
  assert.throws(() => apply(s, { ...move, host: '01' }, 2))
  action(s, 'fail', 1, { host: '02' })
  assert.throws(() => apply(s, move, 2), /offline/)
  action(s, 'stop', 2)
  assert.throws(() => apply(s, { ...move, host: '03' }, 3), /Only running/)
})
test('Rejected live migration does not consume or lose resources', () => {
  const s = create(fresh())
  create(s, { ...full, name: 'other' })
  const old = structuredClone(s)
  assert.throws(() => action(s, 'move', 1, { host: '02' }), /RP-02/)
  assert.deepEqual(s, old)
})
test('Running time survives migration and restart. Termination retains charges', () => {
  const s = create(fresh())
  action(s, 'move', 0.5, { host: '02' })
  action(s, 'restart', 1)
  action(s, 'stop', 1.5)
  action(s, 'start', 4)
  action(s, 'terminate', 4.5)
  const [row] = invoice(s, 7 * hour)
  assert.equal(row.status, 'Terminated')
  assert.equal(row.hours, 2)
  assert.equal(row.price, 8)
  assert.equal(row.cost, 16)
  assert.equal(invoice(s, 0.25 * hour)[0].cost, 2)
  assert.equal(s.vms.length, 0)
  assert.throws(() => action(s, 'start', 8))
})
test('All hosts down stops VM, restoration excludes downtime', () => {
  const s = create(fresh())
  for (const h of s.hosts) action(s, 'fail', 1, { host: h.id })
  assert.equal(s.vms[0].status, 'Stopped')
  assert.equal(place(s, request), undefined)
  action(s, 'restore', 4, { host: s.vms[0].host })
  assert.equal(s.vms[0].status, 'Running')
  assert.equal(invoice(s, 5 * hour)[0].hours, 2)
})
test('Replay restores past host assignment and state', () => {
  const s = create(fresh())
  action(s, 'move', 1, { host: '02' })
  action(s, 'stop', 2)
  action(s, 'terminate', 3)
  assert.equal(replay(s, 1).vms[0].host, '01')
  assert.equal(replay(s, 2).vms[0].host, '02')
  assert.equal(replay(s, 3).vms[0].status, 'Stopped')
  assert.equal(replay(s, 4).vms.length, 0)
})
test('Heatmap reconstructs historic running CPU and RAM per host', () => {
  const s = create(fresh(), { cpu: 12, ram: 8 })
  action(s, 'move', 1, { host: '02' })
  action(s, 'stop', 2)
  const h = heatmap(s, 2 * hour, 3)
  assert.deepEqual(
    h.map((x) => x.cells[0].cpu),
    [50, 0, 0],
  )
  assert.deepEqual(
    h.map((x) => x.cells[1].ram),
    [0, 25, 0],
  )
})
test('Forecast is read-only and tests outages, extra RAM and rejected VMs', () => {
  const s = fresh(),
    before = structuredClone(s)
  assert.equal(forecast(s, { ...request, ram: 32 }, 8).placed.length, 4)
  assert.equal(forecast(s, { ...request, ram: 32 }, 8, '04', 2).placed.length, 6)
  assert.deepEqual(s, before)
})
test('Consolidation powers down an empty host and preserves invoices', () => {
  const s = sample(),
    plan = optimise(s),
    t = 30 * hour
  assert.deepEqual(plan.off, ['04'])
  assert.equal(plan.watts, 120)
  const old = invoice(s, t).map((v) => v.cost)
  apply(s, { type: 'optimise' }, t)
  assert.equal(s.hosts[3].poweredOff, true)
  assert.equal(s.hosts[3].online, false)
  assert.equal(inventory(s)[3].used.cpu, 0)
  assert.deepEqual(
    invoice(s, t).map((v) => v.cost),
    old,
  )
  action(s, 'restore', 31, { host: '04' })
  assert.equal(s.hosts[3].online, true)
})
test('Scale-out uses the group mean, excludes other tenants and requires strictly above threshold', () => {
  const s = create(fresh())
  create(s, { name: 'two' })
  create(s, { tenant: 'AI Lab' })
  assert.equal(members(s, s.vms[0]).length, 2)
  const sample = { threshold: 70, readings: { 'vm-1': 50, 'vm-2': 90 } }
  action(s, 'scale', 1, sample)
  assert.equal(s.vms.length, 3)
  action(s, 'scale', 2, { ...sample, threshold: 69 })
  assert.equal(s.vms.length, 4)
  assert.equal(s.vms.at(-1).tenant, 'CSE Department')
  assert.throws(() => action(s, 'scale', 3, sample))
})
test('Tenant cannot change another group or alter the shared pool', () => {
  const s = create(fresh())
  for (const command of [
    { type: 'terminate', id: 'vm-1' },
    { type: 'fail', host: '01' },
    { type: 'tenant', name: 'X' },
    { type: 'optimise' },
    request,
  ])
    assert.throws(() => apply(s, command, 0, 'AI Lab'))
  assert.equal(s.vms.length, 1)
})
