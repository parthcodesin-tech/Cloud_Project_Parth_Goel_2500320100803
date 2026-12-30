import { variant } from './variant.js'

export const dimensions = ['cpu', 'ram']
export const systems = variant.images
export const strategies = variant.policies
const seedHost = Symbol('fixture host')
export const hour = 3600000
export const total = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0)
const quantities = (rows) => Object.fromEntries(dimensions.map((k) => [k, total(rows, k)]))
export class Issue extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}
function check(ok, msg, status) {
  if (!ok) throw new Issue(msg, status)
}
function validateSize(size) {
  for (const k of dimensions)
    check(
      Number.isSafeInteger(size[k]) && size[k] >= 1 && size[k] <= 100000,
      'Use positive whole numbers up to 100000 for vCPU and RAM.',
    )
}
function validName(input) {
  check(
    typeof input === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9 ._-]{0,39}$/.test(input.trim()),
    'Use 1–40 letters, numbers, spaces, dots, hyphens or underscores. Start with a letter or number.',
  )
  return input.trim()
}
export function inventory(state) {
  return state.hosts.map((h) => {
    const machines = state.vms.filter((v) => v.host === h.id)
    const used = quantities(machines.filter((v) => v.status === 'Running'))
    const free = Object.fromEntries(dimensions.map((k) => [k, h[k] - used[k]]))
    const load = dimensions.reduce((n, k) => n + used[k] / h[k], 0) / dimensions.length
    return { ...h, machines, used, free, load }
  })
}
export function fits(host, size) {
  return host.online && dimensions.every((k) => host.free[k] >= size[k])
}
export function place(state, size, strategy = state.policy, exclude = '') {
  validateSize(size)
  check(strategies.includes(strategy), 'Invalid placement strategy.')
  const choices = inventory(state).filter((h) => h.id !== exclude && fits(h, size))
  // Ties keep host order. Best fit minimises spare fractions after placement.
  const spare = (h) => dimensions.reduce((sum, k) => sum + (h.free[k] - size[k]) / h[k], 0)
  if (strategy === 'Best fit') choices.sort((a, b) => spare(a) - spare(b))
  return choices[0]?.id
}
export function initial(seed = false, now = Date.now(), profile = variant) {
  const s = {
    revision: 0,
    policy: profile.defaultAlgorithm,
    profile: structuredClone(profile),
    started: now - (seed ? 25 * hour : 0),
    hosts: profile.hosts.map((h) => ({ ...h, online: true, poweredOff: false })),
    tenants: ['CSE Department', 'AI Lab', 'Robotics Club'],
    vms: [],
    events: [],
  }
  if (!seed) return s
  // The example workload goes through the same validator as a real request.
  const samples = [
    ['edge-proxy', 'Alpine', 0, 2, 4, '01', 25],
    ['postgres-01', 'Debian', 1, 4, 12, '02', 25],
    ['build-runner', 'Fedora', 2, 4, 4, '03', 25],
    ['auth-service', 'Ubuntu', 0, 2, 4, '02', 22],
    ['media-store', 'Debian', 2, 4, 8, '01', 19],
    ['cache-east', 'Alpine', 1, 2, 4, '03', 16],
    ['dev-desktop', 'Windows', 2, 4, 12, '03', 13],
    ['model-worker', 'Ubuntu', 1, 6, 16, '02', 10],
    ['api-gateway', 'Ubuntu', 0, 2, 4, '04', 7],
    ['analytics-db', 'Debian', 1, 4, 12, '01', 5],
    ['web-prod-01', 'Ubuntu', 0, 2, 4, '03', 2],
    ['lab-notebook', 'Ubuntu', 1, 2, 8, '01', 0.6],
  ]
  const plan = samples.map(([name, os, t, cpu, ram, host, age]) => [
    age,
    { type: 'create', name, os, tenant: s.tenants[t], cpu, ram, [seedHost]: host },
  ])
  for (const [age, id, type] of [
    [17, 'vm-3', 'stop'],
    [14, 'vm-3', 'start'],
    [11, 'vm-7', 'stop'],
    [8, 'vm-1', 'stop'],
    [6, 'vm-1', 'start'],
    [3, 'vm-3', 'stop'],
  ])
    plan.push([age, { type, id }])
  for (const [age, command] of plan.sort((a, b) => b[0] - a[0])) {
    try {
      apply(s, command, now - age * hour)
    } catch (e) {
      if (!(e instanceof Issue)) throw e
    }
  }
  return s
}
export function costRate(vm, rates) {
  return dimensions.reduce((sum, k) => sum + vm[k] * rates[k], 0)
}
// Derive costs from immutable VM snapshots. Price is captured on creation.
// Closing and re-opening at the same time makes migration and restart neutral.
export function invoice(state, until = Date.now()) {
  const rows = new Map()
  function settle(r, end) {
    if (r.vm.status === 'Running') r.ms += Math.max(0, end - r.at)
    r.at = end
  }
  for (const e of state.events) {
    if (!e.vm || e.at > until) continue
    const r = rows.get(e.vm.id) || { ms: 0, vm: e.vm, at: e.at }
    settle(r, e.at)
    r.vm = e.vm
    rows.set(e.vm.id, r)
  }
  return [...rows.values()].map((r) => {
    settle(r, until)
    return { ...r.vm, hours: r.ms / hour, cost: (r.ms / hour) * r.vm.price }
  })
}
export function replay(state, count) {
  const s = {
    ...state,
    vms: [],
    hosts: state.profile.hosts.map((h) => ({ ...h, online: true, poweredOff: false })),
    tenants: state.tenants.slice(0, 3),
    events: state.events.slice(0, count),
  }
  for (const e of s.events) {
    if (e.hostChange)
      Object.assign(
        s.hosts.find((h) => h.id === e.hostChange.id),
        e.hostChange,
      )
    if (e.type === 'tenant' && !s.tenants.includes(e.tenant)) s.tenants.push(e.tenant)
    if (e.vm) {
      s.vms = s.vms.filter((v) => v.id !== e.vm.id)
      if (e.vm.status !== 'Terminated') s.vms.push({ ...e.vm })
    }
  }
  return s
}
export function forecast(
  state,
  size,
  count,
  offline = '',
  multiplier = 1,
  strategy = state.policy,
) {
  validateSize(size)
  check(Number.isInteger(count) && count >= 0 && count <= 100, 'Try between 0 and 100 machines.')
  check([1, 2].includes(multiplier), 'Invalid RAM multiplier.')
  const test = structuredClone(state)
  for (const h of test.hosts) h.ram *= multiplier
  let failures = test.vms.filter((v) => v.awaitingRecovery).length
  if (offline) {
    apply(test, { type: 'fail', host: offline })
    failures = test.vms.filter((v) => v.awaitingRecovery).length
  }
  const placed = []
  for (let i = 0; i < count; i++) {
    const host = place(test, size, strategy)
    if (!host) break
    placed.push(host)
    test.vms.push({ ...size, host, status: 'Running' })
  }
  return { placed, failures, hosts: inventory(test) }
}

export function capacityReason(state, size, id) {
  const pool = inventory(state).filter((h) => !id || h.id === id)
  if (!pool.length) return 'Unknown host ' + id + '.'
  const hosts = pool.filter((h) => h.online)
  if (!hosts.length)
    return id ? 'RP-' + id + ' is offline.' : 'No hosts are online. Restore or power on a host.'
  const who = id ? 'RP-' + id + ' does not have ' : 'No host has '
  const max = (k) => Math.max(...hosts.map((h) => h.free[k]))
  if (max('ram') < size.ram)
    return who + size.ram + ' GB free RAM. Maximum available is ' + max('ram') + ' GB.'
  if (max('cpu') < size.cpu)
    return who + size.cpu + ' free vCPU. Maximum available is ' + max('cpu') + '.'
  return (
    'No single online host has both ' + size.cpu + ' free vCPU and ' + size.ram + ' GB free RAM.'
  )
}

// Plan on a copy. Evacuate a source only if all its running VMs can fit.
// Stopped records retain their preferred host even when it powers down.
export function optimise(state) {
  let trial = structuredClone(state)
  const moves = [],
    off = []
  const running = (h) => h.machines.filter((v) => v.status === 'Running')
  while (true) {
    const choices = inventory(trial)
      .filter((h) => h.online)
      .sort((a, b) => a.load - b.load)
    let progress = false
    for (const h of choices) {
      if (choices.length <= 1) break
      const work = structuredClone(trial),
        batch = []
      const jobs = running(h).sort((a, b) => b.ram - a.ram || b.cpu - a.cpu)
      for (const v of jobs) {
        const host = place(work, v, 'Best fit', h.id)
        if (!host) break
        work.vms.find((x) => x.id === v.id).host = host
        batch.push({ id: v.id, name: v.name, from: h.id, host })
      }
      if (batch.length !== jobs.length) continue
      work.hosts.find((x) => x.id === h.id).online = false
      moves.push(...batch)
      off.push(h.id)
      trial = work
      progress = true
      break
    }
    if (!progress) break
  }
  return off.length ? { moves, off, watts: state.profile.idleWatts * off.length } : null
}

// Sample a tenant's running machines of the same image and size as its template.
export function members(s, template) {
  return s.vms.filter(
    (v) =>
      v.status === 'Running' &&
      v.tenant === template.tenant &&
      v.os === template.os &&
      v.cpu === template.cpu &&
      v.ram === template.ram,
  )
}
export function samples(s, template, readings) {
  const group = members(s, template)
  check(group.length > 0, 'Choose a running template.')
  const values = group.map((v) => readings?.[v.id])
  check(
    values.every((n) => Number.isFinite(n) && n >= 0 && n <= 100),
    'Supply a CPU reading from 0 to 100 for every group member.',
  )
  return values.reduce((sum, n) => sum + n, 0) / values.length
}
export function heatmap(s, now = Date.now(), count = 12) {
  const active = new Map()
  let j = 0
  return Array.from({ length: count }, (_, i) => {
    const at = now - hour * (count - i - 1)
    while (j < s.events.length && s.events[j].at <= at) {
      const v = s.events[j++].vm
      if (v?.status === 'Running') active.set(v.id, v)
      else if (v) active.delete(v.id)
    }
    return {
      at,
      cells: s.hosts.map((h) => {
        const running = [...active.values()].filter((v) => v.host === h.id)
        return {
          host: h.id,
          cpu: Math.round((100 * total(running, 'cpu')) / h.cpu),
          ram: Math.round((100 * total(running, 'ram')) / h.ram),
        }
      }),
    }
  })
}
export function apply(s, c, now = Date.now(), scope = null) {
  check(c && typeof c.type === 'string', 'Choose an operation.')
  const at = Math.max(now, s.events.at(-1)?.at ?? s.started)
  const admin = () => check(!scope, 'Operator access required.', 403)
  function record(type, detail, vm, hostChange, tenant) {
    s.events.push({
      seq: s.events.length + 1,
      type,
      at,
      detail,
      tenant: vm?.tenant ?? tenant,
      vm: vm ? { ...vm } : undefined,
      hostChange,
    })
  }
  const target = () => inventory(s).find((h) => h.id === c.host)
  if (c.type === 'policy') {
    admin()
    check(strategies.includes(c.policy), 'Choose Best fit or First fit.')
    s.policy = c.policy
    record('policy', 'Placement changed to ' + c.policy)
  } else if (c.type === 'scale') {
    admin()
    const base = s.vms.find((v) => v.id === c.id && v.status === 'Running')
    check(base, 'Choose a running template.')
    check(
      Number.isFinite(c.threshold) && c.threshold >= 0 && c.threshold <= 100,
      'Threshold must be 0–100%.',
    )
    const average = samples(s, base, c.readings)
    const high = average > c.threshold
    const caption =
      'Mean CPU ' + average.toFixed(1) + '% · ' + (high ? 'added one VM' : 'no change')
    if (high) {
      let n = s.events.length + 1
      while (s.vms.some((v) => v.name.toLowerCase() === 'scale-' + n)) n++
      apply(
        s,
        {
          type: 'create',
          name: 'scale-' + n,
          tenant: base.tenant,
          os: base.os,
          cpu: base.cpu,
          ram: base.ram,
        },
        at,
      )
    }
    record('scale', caption, null, null, base.tenant)
    Object.assign(s.events.at(-1), { threshold: c.threshold, average, template: base.id })
  } else if (c.type === 'tenant') {
    admin()
    const name = validName(c.name)
    check(!s.tenants.some((t) => t.toLowerCase() === name.toLowerCase()), 'Tenant already exists.')
    check(s.tenants.length < 50, 'Tenant limit reached.')
    s.tenants.push(name)
    record('tenant', 'Added ' + name, null, null, name)
  } else if (c.type === 'create') {
    validateSize(c)
    const name = validName(c.name)
    check(!scope || scope === c.tenant, 'Access denied.', 403)
    check(
      s.tenants.includes(c.tenant) && systems.includes(c.os),
      'Select a tenant and operating system.',
    )
    check(
      !s.vms.some((v) => v.tenant === c.tenant && v.name.toLowerCase() === name.toLowerCase()),
      'This tenant already has a VM with that name.',
    )
    check(
      !c.host && !c.strategy,
      'Placement is automatic. Administrators change the policy in Settings.',
    )
    const host = c[seedHost] || place(s, c)
    const destination = inventory(s).find((h) => h.id === host)
    if (!destination || !fits(destination, c)) throw new Issue(capacityReason(s, c), 409)
    const vm = {
      id: 'vm-' + (1 + s.events.filter((e) => e.type === 'create').length),
      name,
      host,
      os: c.os,
      tenant: c.tenant,
      cpu: c.cpu,
      ram: c.ram,
      status: 'Running',
      price: costRate(c, s.profile.rates),
    }
    s.vms.push(vm)
    record('create', name + ' deployed on RP-' + host, vm)
  } else if (['fail', 'restore'].includes(c.type)) {
    admin()
    const host = s.hosts.find((h) => h.id === c.host)
    check(host && host.online === (c.type === 'fail'), 'Host not found or already in that state.')
    const wasOff = host.poweredOff
    host.online = !host.online
    host.poweredOff = false
    record(
      c.type,
      'RP-' + host.id + (host.online ? (wasOff ? ' powered on' : ' restored') : ' failed'),
      null,
      { id: host.id, online: host.online, poweredOff: false },
    )
    for (const v of s.vms.filter((v) => v.host === host.id)) {
      if (host.online) {
        if (!v.awaitingRecovery) continue
        const dest = fits(target(), v) ? host.id : place(s, v)
        if (!dest) continue
        v.host = dest
        v.status = 'Running'
        delete v.awaitingRecovery
        record('recover', v.name + ' restored on RP-' + dest, v)
      } else if (v.status === 'Running') {
        const dest = place(s, v)
        if (dest) {
          v.host = dest
          record('recover', v.name + ' recovered from RP-' + host.id + ' to RP-' + dest, v)
        } else {
          v.awaitingRecovery = true
          v.status = 'Stopped'
          record('stranded', v.name + ' stopped pending recovery on RP-' + host.id, v)
        }
      }
    }
  } else if (c.type === 'optimise') {
    admin()
    const plan = optimise(s)
    check(plan, 'No additional host can be powered off.')
    for (const m of plan.moves) apply(s, { type: 'move', id: m.id, host: m.host }, at)
    for (const id of plan.off) {
      const h = s.hosts.find((h) => h.id === id)
      check(
        !s.vms.some((v) => v.host === id && v.status === 'Running'),
        'Host still has running workloads.',
      )
      h.online = false
      h.poweredOff = true
      record('power', 'RP-' + id + ' powered off', null, { id, online: false, poweredOff: true })
    }
  } else {
    const vm = s.vms.find((v) => v.id === c.id && (!scope || v.tenant === scope))
    check(vm, 'Machine not found.', 404)
    let detail = vm.name
    switch (c.type) {
      case 'stop':
      case 'restart':
        check(vm.status === 'Running', 'Only running machines can be stopped or restarted.')
        if (c.type === 'stop') vm.status = 'Stopped'
        detail += c.type === 'stop' ? ' stopped' : ' restarted'
        break
      case 'start': {
        check(vm.status === 'Stopped', 'Only stopped machines can be started.')
        const previous = vm.host
        const home = inventory(s).find((h) => h.id === previous)
        const host = fits(home, vm) ? previous : place(s, vm)
        if (!host) throw new Issue('Cannot start ' + vm.name + '. ' + capacityReason(s, vm), 409)
        if (host !== previous) {
          vm.host = host
          record(
            'move',
            vm.name + ' reassigned from RP-' + previous + ' to RP-' + host + ' on start',
            vm,
          )
        }
        vm.status = 'Running'
        delete vm.awaitingRecovery
        detail += ' started'
        break
      }
      case 'move':
        admin()
        check(vm.status === 'Running', 'Only running VMs can be migrated.')
        check(c.host && vm.host !== c.host, 'Choose another host.')
        if (!target() || !fits(target(), vm)) throw new Issue(capacityReason(s, vm, c.host), 409)
        detail += ' moved from RP-' + vm.host + ' to RP-' + c.host
        vm.host = c.host
        break
      case 'terminate':
        vm.status = 'Terminated'
        delete vm.awaitingRecovery
        s.vms = s.vms.filter((x) => x !== vm)
        detail += ' terminated'
        break
      default:
        throw new Issue('Unknown operation.')
    }
    record(c.type, detail, vm)
  }
  return s
}
