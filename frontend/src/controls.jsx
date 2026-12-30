import React, { useState } from 'react'
import {
  Search,
  ArrowRight,
  ArrowRightLeft,
  Ellipsis,
  RotateCw,
  Power,
  Trash2,
  X,
  Server,
  ChevronRight,
  Download,
  FlaskConical,
  Zap,
  History as Rewind,
} from 'lucide-react'
import { motion } from 'framer-motion'
import {
  inventory,
  fits,
  systems,
  strategies,
  heatmap,
  members,
  samples,
  dimensions,
  forecast,
  optimise,
  invoice,
  total,
  replay,
  costRate,
  place,
} from '../../backend/services/engine.js'
import { Status, fields, Resources, money, time, nodename } from './visuals'

export function Button({ icon: Icon, children, kind = '', ...rest }) {
  return (
    <button className={'btn ' + kind} {...rest}>
      {Icon && <Icon size={16} />}
      {children}
    </button>
  )
}
function OS({ value }) {
  const color = {
    Ubuntu: '#f78a5c',
    Windows: '#61afff',
    Alpine: '#58d8d8',
    Debian: '#f773a2',
    Fedora: '#a998ff',
  }[value]
  return (
    <span className="os" style={{ '--accent': color }}>
      {value[0]}
    </span>
  )
}
function SizeFields({ size, change }) {
  return (
    <div className="sizes">
      {dimensions.map((k, i) => (
        <label key={k}>
          {fields[i]}
          {i ? ' (GB)' : ''}
          <input
            type="number"
            min="1"
            max="100000"
            required
            value={size[k]}
            onChange={(e) => change({ ...size, [k]: e.target.value === '' ? '' : +e.target.value })}
          />
        </label>
      ))}
    </div>
  )
}
function Select({ label, value, onChange, options }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  )
}
export function MachineTable({ s, open, go, short = false, moveOnly = false }) {
  const [q, filter] = useState(''),
    [status, pick] = useState('All states')
  const list = [...s.vms]
    .reverse()
    .filter(
      (v) =>
        (!moveOnly || v.status === 'Running') &&
        (status === 'All states' || v.status === status) &&
        [v.name, v.tenant, v.os, nodename(v.host)]
          .join(' ')
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
  return (
    <section className="panel tablepanel">
      <div className="pair panelhead">
        <h2>
          {moveOnly ? 'Select a machine' : 'Virtual machines'}{' '}
          <b className="counter">{s.vms.length}</b>
        </h2>
        {short ? (
          <button className="link" onClick={() => go('Machines')}>
            View all <ArrowRight size={14} />
          </button>
        ) : (
          <select
            className="compact"
            aria-label="Filter by status"
            value={status}
            onChange={(e) => pick(e.target.value)}
          >
            {['All states', 'Running', 'Stopped'].map((st) => (
              <option key={st}>{st}</option>
            ))}
          </select>
        )}
      </div>
      {!short && (
        <label className="search">
          <Search size={16} />
          <input
            placeholder="Search machines, tenants or hosts"
            value={q}
            onChange={(e) => filter(e.target.value)}
          />
        </label>
      )}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {['Machine name', 'Status', 'Tenant', 'Host', 'vCPU', 'RAM', 'Image', ''].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.slice(0, short ? 5 : undefined).map((v) => (
              <tr
                key={v.id}
                className="clickable"
                onClick={() => open({ type: moveOnly ? 'move' : 'machine', id: v.id })}
              >
                <td>
                  <span className="rowname">
                    <OS value={v.os} />
                    {v.name}
                  </span>
                </td>
                <td>
                  <Status value={v.status} />
                </td>
                <td>{v.tenant}</td>
                <td className="mono">{nodename(v.host)}</td>
                <td>{v.cpu}</td>
                <td>{v.ram} GB</td>
                <td>{v.os}</td>
                <td>
                  <button aria-label={'Manage ' + v.name} className="iconbtn">
                    {moveOnly ? <ArrowRightLeft size={17} /> : <Ellipsis size={19} />}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!list.length && (
        <div className="empty">
          {s.vms.length
            ? 'No matching VMs. Migration requires a running VM.'
            : 'Create a VM to see it here.'}
        </div>
      )}
    </section>
  )
}
export function HostList({ s, open, now }) {
  return (
    <>
      <div className="grid2">
        {inventory(s).map((h) => (
          <section className="panel padded" key={h.id}>
            <div className="pair">
              <h2>
                <Server size={18} />
                {nodename(h.id)}
              </h2>
              <Status value={h.online ? 'Online' : h.poweredOff ? 'Powered off' : 'Offline'} />
            </div>
            <Resources h={h} />
            <div className="pair">
              <span className="quiet">{h.machines.length} machines</span>
              <Button onClick={() => open({ type: 'host', id: h.id })}>
                Manage host <ChevronRight size={15} />
              </Button>
            </div>
          </section>
        ))}
      </div>
      <Heatmap s={s} now={now} />
    </>
  )
}
export function Modal({ modal, s, user, open, run, login, busy, error, now }) {
  const { type, id } = modal
  const vm = s.vms.find((v) => v.id === id)
  const hosts = inventory(s),
    h = hosts.find((x) => x.id === id)
  const [size, setSize] = useState({ cpu: 2, ram: 4 }),
    [name, setName] = useState(''),
    [password, setPassword] = useState(''),
    [os, setOS] = useState('Ubuntu'),
    [tenant, setTenant] = useState(s.tenants[0]),
    [host, setHost] = useState('')
  const close = () => open(null)
  const wrap = (title, body) => (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) close()
      }}
    >
      <motion.section
        className="panel dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ scale: 0.98, opacity: 0, y: 8 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
      >
        <div className="pair">
          <h2>{title}</h2>
          <button className="iconbtn" onClick={close} disabled={busy} aria-label="Close">
            <X size={19} />
          </button>
        </div>
        {body}
        {error && (
          <div role="alert" className="err">
            {error}
          </div>
        )}
      </motion.section>
    </div>
  )
  const form = (fn, contents, title, danger = false) => (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (!busy) fn()
      }}
    >
      {contents}
      <div className="actions">
        <Button type="button" onClick={close} disabled={busy}>
          Cancel
        </Button>
        <Button kind={danger ? 'danger' : 'primary'} type="submit" disabled={busy}>
          {busy ? 'Working…' : title}
        </Button>
      </div>
    </form>
  )
  const namebox = (label, example) => (
    <label>
      {label}
      <input
        autoFocus
        required
        maxLength={40}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={example}
      />
    </label>
  )
  if (type === 'login')
    return wrap(
      'Sign in to server',
      form(
        () => login(name, password),
        <>
          <p>
            Sign in as an operator, evaluator or tenant. Refreshing the page signs you out and
            returns to the separate browser demo.
          </p>
          {namebox('Username', 'evaluator')}
          <label>
            Password
            <input
              type="password"
              required
              value={password}
              autoComplete="current-password"
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
        </>,
        'Sign in',
      ),
    )
  if (type === 'tenant')
    return wrap(
      'Add tenant',
      form(
        () => run({ type, name }),
        <>
          {namebox('Tenant name', 'Science Club')}
          <p>
            Operators can assign machines to this billing group. Account access is configured on the
            server.
          </p>
        </>,
        'Add tenant',
      ),
    )
  if (type === 'create') {
    let predicted
    try {
      predicted = place(s, size)
    } catch {}
    return wrap(
      'Create virtual machine',
      form(
        () => run({ type, name, tenant, os, ...size }),
        <>
          {namebox('Machine name', 'web-service-01')}
          <div className="duo">
            <Select label="Tenant" value={tenant} onChange={setTenant} options={s.tenants} />
            <Select label="Operating system" value={os} onChange={setOS} options={systems} />
          </div>
          <SizeFields size={size} change={setSize} />
          <p>
            Active policy · {s.policy}
            {user.scope ? '' : ' · Change in Settings'}
          </p>
          <div className="box pair">
            <span>
              {user.scope
                ? 'Server checks capacity'
                : predicted
                  ? 'Expected · ' + nodename(predicted)
                  : 'No available host'}
            </span>
            <strong>{money(costRate(size, s.profile.rates))} / h</strong>
          </div>
        </>,
        'Create VM',
      ),
    )
  }
  if (type === 'host' && h)
    return wrap(
      nodename(id) + ' · ' + (h.online ? 'Online' : h.poweredOff ? 'Powered off' : 'Offline'),
      <>
        <Resources h={h} />
        {h.machines.map((v) => (
          <button
            className="listitem"
            key={v.id}
            onClick={() => open({ type: 'machine', id: v.id })}
          >
            {v.name}
            <Status value={v.status} />
            <ChevronRight size={16} />
          </button>
        ))}
        {!h.machines.length && <p>No machines assigned.</p>}
        <div className="actions">
          <Button
            kind={h.online ? 'warn' : 'primary'}
            onClick={() =>
              h.online ? open({ type: 'fail', id }) : run({ type: 'restore', host: id })
            }
            disabled={busy}
          >
            {h.online ? 'Simulate failure' : h.poweredOff ? 'Power on' : 'Restore host'}
          </Button>
        </div>
      </>,
    )
  if (type === 'machine' && vm) {
    const row = invoice(s, now).find((v) => v.id === id)
    return wrap(
      vm.name,
      <div className="stack">
        <div className="pair">
          <span className="rowname">
            <OS value={vm.os} />
            {vm.os}
          </span>
          <Status value={vm.status} />
        </div>
        <div className="box">
          {[
            ['Tenant', vm.tenant],
            ['Host', nodename(vm.host)],
            ['Resources', vm.cpu + ' vCPU · ' + vm.ram + ' GB RAM'],
            ['Running rate', money(vm.price) + '/h'],
            ['Charges', money(row.cost)],
          ].map(([a, b]) => (
            <div className="pair" key={a}>
              <span>{a}</span>
              <strong>{b}</strong>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {
            <Button
              icon={Power}
              disabled={busy}
              onClick={() => run({ type: vm.status === 'Running' ? 'stop' : 'start', id })}
            >
              {vm.status === 'Running' ? 'Stop' : 'Start'}
            </Button>
          }
          {vm.status === 'Running' && (
            <Button icon={RotateCw} disabled={busy} onClick={() => run({ type: 'restart', id })}>
              Restart
            </Button>
          )}
          {!user.scope && vm.status === 'Running' && (
            <Button icon={ArrowRightLeft} onClick={() => open({ type: 'move', id })}>
              Migrate
            </Button>
          )}
          <Button kind="warn" icon={Trash2} onClick={() => open({ type: 'terminate', id })}>
            Terminate
          </Button>
        </div>
      </div>,
    )
  }
  if (type === 'move' && vm)
    return wrap(
      'Migrate ' + vm.name,
      form(
        () => run({ type, id, host }),
        <>
          <p>
            Currently on {nodename(vm.host)} · {vm.cpu} vCPU · {vm.ram} GB RAM
          </p>
          <label>
            Destination host
            <select
              aria-label="Destination host"
              required
              value={host}
              onChange={(e) => setHost(e.target.value)}
            >
              <option value="">Select a host</option>
              {hosts
                .filter((h) => h.id !== vm.host)
                .map((h) => (
                  <option value={h.id} key={h.id} disabled={!fits(h, vm)}>
                    {nodename(h.id)} ·{' '}
                    {user.scope
                      ? 'check on submit'
                      : h.free.cpu + ' vCPU, ' + h.free.ram + ' GB RAM free'}
                    {!fits(h, vm) ? ' · unavailable' : ''}
                  </option>
                ))}
            </select>
          </label>
          <p>Moving a running VM keeps its billing interval continuous.</p>
        </>,
        'Migrate VM',
      ),
    )
  if (type === 'terminate' && vm)
    return wrap(
      'Terminate ' + vm.name + '?',
      form(
        () => run({ type, id }),
        <p>Resources will be released. Past usage will remain in the invoice and event log.</p>,
        'Terminate VM',
        true,
      ),
    )
  if (type === 'fail' && h)
    return wrap(
      'Take ' + nodename(id) + ' offline?',
      form(
        () => run({ type, host: id }),
        <p>
          RackPilot will try to relocate {h.machines.filter((v) => v.status === 'Running').length}{' '}
          running machine(s). A machine without a destination stops until recovery. Stopped machines
          use no CPU or RAM.
        </p>,
        'Simulate failure',
        true,
      ),
    )
  if (type === 'reset')
    return wrap(
      'Reset sample workspace?',
      form(
        () => run({ type }),
        <p>
          This replaces all current {user.key === 'demo' ? 'browser demo' : 'evaluator'} changes,
          invoices and events with the original sample workload.
        </p>,
        'Reset demo',
        true,
      ),
    )
  return wrap('Record unavailable', <p>Close this window to refresh the list.</p>)
}

export function Billing({ s, now }) {
  const [tenant, choose] = useState('')
  const rows = invoice(s, now).filter((v) => !tenant || v.tenant === tenant)
  function exportCSV() {
    const data = [
      ['Machine ID', 'Machine', 'Tenant', 'State', 'Hours', 'INR per hour', 'Amount INR'],
      ...rows.map((v) => [
        v.id,
        v.name,
        v.tenant,
        v.status,
        v.hours.toFixed(6),
        v.price.toFixed(2),
        v.cost.toFixed(4),
      ]),
      ['Total', '', '', '', '', '', total(rows, 'cost').toFixed(2)],
    ]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([data.map((r) => r.join(',')).join('\r\n')], { type: 'text/csv' }),
    )
    a.download = 'RackPilot-invoice.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <section className="panel tablepanel">
      <div className="pair panelhead">
        <h2>Usage invoice</h2>
        <Button icon={Download} onClick={exportCSV}>
          Export CSV
        </Button>
      </div>
      <div className="bill">
        <div>
          <p>Simulated charges · INR</p>
          <h1>{money(total(rows, 'cost'))}</h1>
        </div>
        <select
          className="compact"
          aria-label="Invoice tenant"
          value={tenant}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">All visible tenants</option>
          {s.tenants.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {['Name', 'Tenant', 'Status', 'Hours', 'Rate / h', 'Total'].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.id}>
                <td>{v.name}</td>
                <td>{v.tenant}</td>
                <td>
                  <Status value={v.status} />
                </td>
                <td>{v.hours.toFixed(3)}</td>
                <td>{money(v.price)}</td>
                <td>{money(v.cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="footnote">
        From {new Date(s.started).toLocaleString()} through {new Date(now).toLocaleString()}. Prices
        apply only while running. Totals use unrounded amounts.
      </p>
    </section>
  )
}

export function Lab({ s, run, busy }) {
  const [size, setSize] = useState({ cpu: 2, ram: 4 }),
    [count, setCount] = useState(5),
    [host, setHost] = useState(''),
    [twice, double] = useState(false),
    [strategy, setStrategy] = useState(s.policy)
  const plan = optimise(s)
  let result
  try {
    result = forecast(s, size, count, host, twice ? 2 : 1, strategy)
  } catch {}
  return (
    <div className="stack">
      <div className="panel padded stack">
        <h2>
          <Zap size={18} />
          Cloud optimiser
        </h2>
        <div className="box pair">
          <span>Powered off · {s.hosts.filter((h) => h.poweredOff).length} hosts</span>
          <strong>
            {(
              (s.hosts.filter((h) => h.poweredOff).length * s.profile.idleWatts * 24) /
              1000
            ).toFixed(2)}{' '}
            kWh saved / day
          </strong>
        </div>
        <p>
          Estimate assumes {s.profile.idleWatts} W idle draw per powered-off host for 24 hours. Use
          Physical servers to power it on again. Stopped VM records keep their preferred host.
        </p>
        {plan ? (
          <>
            <p>
              Move {plan.moves.length} running VM(s) and power off{' '}
              {plan.off.map(nodename).join(', ')}. Estimated additional savings ·{' '}
              {((plan.watts * 24) / 1000).toFixed(2)} kWh/day.
            </p>
            {plan.moves.map((m, i) => (
              <div className="pair box" key={i}>
                {m.name} · {nodename(m.from)}
                <ArrowRight size={15} />
                {nodename(m.host)}
              </div>
            ))}
            <div>
              <Button kind="primary" disabled={busy} onClick={() => run({ type: 'optimise' })}>
                Consolidate hosts
              </Button>
            </div>
          </>
        ) : (
          <p>No additional hosts can be powered off.</p>
        )}
      </div>
      <Scaling s={s} run={run} busy={busy} />
      <div className="grid2">
        <section className="panel padded stack">
          <h2>
            <FlaskConical size={18} />
            What-if simulator
          </h2>
          <p>Test a change on a copy of the cluster. The result updates as you type.</p>
          <div className="duo">
            <label>
              New machines
              <input
                type="number"
                min="0"
                max="100"
                value={count}
                onChange={(e) => setCount(e.target.value === '' ? '' : +e.target.value)}
              />
            </label>
            <Select label="Policy" value={strategy} onChange={setStrategy} options={strategies} />
          </div>
          <SizeFields size={size} change={setSize} />
          <label>
            Simulate outage
            <select value={host} onChange={(e) => setHost(e.target.value)}>
              <option value="">No additional outage</option>
              {s.hosts
                .filter((h) => h.online)
                .map((h) => (
                  <option key={h.id} value={h.id}>
                    {nodename(h.id)}
                  </option>
                ))}
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={twice} onChange={(e) => double(e.target.checked)} />
            Double host RAM
          </label>
        </section>
        <section className="panel padded stack">
          <h2>Projected placement</h2>
          {result ? (
            <>
              <h1>
                {result.placed.length} / {count} fit
              </h1>
              <p>
                {count - result.placed.length} rejected · {result.failures} stranded after outage
              </p>
              {result.hosts.map((h) => (
                <div key={h.id} className="pair box">
                  {nodename(h.id)}
                  <strong>
                    {h.online
                      ? '+' + result.placed.filter((x) => x === h.id).length + ' new VMs'
                      : 'Offline'}
                  </strong>
                </div>
              ))}
            </>
          ) : (
            <p>Use 0–100 machines and positive whole resource values.</p>
          )}
        </section>
      </div>
    </div>
  )
}

export function Events({ s, now, scope }) {
  const [cursor, set] = useState(null)
  const pos = cursor ?? s.events.length
  const past = replay(s, pos)
  const at = cursor === null ? now : (s.events[pos - 1]?.at ?? s.started)
  return (
    <div className="stack">
      <section className="panel padded stack">
        <div className="pair">
          <h2>
            <Rewind size={17} />
            Time machine
          </h2>
          <Button onClick={() => set(null)}>Return to live</Button>
        </div>
        <p>
          Drag to an event to inspect the workspace immediately after it. This view is read-only.
        </p>
        <input
          aria-label="History position"
          type="range"
          min="0"
          max={s.events.length}
          value={pos}
          onChange={(e) => set(+e.target.value)}
        />
        <div className="pair">
          <strong>
            {cursor === null ? 'Live' : 'Event ' + pos} · {new Date(at).toLocaleString()}
          </strong>
          <span>
            {past.vms.length} VMs · {money(total(invoice(past, at), 'cost'))}
          </span>
        </div>
        <div className="grid2">
          {past.hosts.map((h) => (
            <div key={h.id} className="box">
              <strong>
                {nodename(h.id)} {!scope && !h.online ? '· Offline' : ''}
              </strong>
              <p>
                {past.vms
                  .filter((v) => v.host === h.id)
                  .map((v) => v.name + ' (' + v.status + ')')
                  .join(', ') || 'Empty'}
              </p>
            </div>
          ))}
        </div>
      </section>
      <section className="panel padded">
        <h2>Event log</h2>
        {[...s.events].reverse().map((e, i) => (
          <button
            key={i}
            onClick={() => set(s.events.length - i)}
            className={'listitem event ' + (pos === s.events.length - i ? 'chosen' : '')}
          >
            <small className="mono">{time(e.at)}</small>
            <b>{e.type}</b>
            <span>{e.detail}</span>
          </button>
        ))}
        {!s.events.length && <p>No events recorded yet.</p>}
      </section>
    </div>
  )
}

function Heatmap({ s, now }) {
  const [metric, setMetric] = useState('cpu')
  const history = React.useMemo(() => heatmap(s, now), [s, Math.floor(now / 60000)])
  return (
    <section className="panel padded stack">
      <div className="pair">
        <h2>Host utilisation · 12 hours</h2>
        <select
          aria-label="Heatmap resource"
          className="compact"
          value={metric}
          onChange={(e) => setMetric(e.target.value)}
        >
          <option value="cpu">vCPU</option>
          <option value="ram">RAM</option>
        </select>
      </div>
      <div className="scroll">
        <div className="heat">
          <span>Host</span>
          {history.map((t, j) => (
            <span key={j}>{j === history.length - 1 ? 'Now' : time(t.at)}</span>
          ))}
          {s.hosts.map((h, i) => (
            <React.Fragment key={h.id}>
              <strong>{nodename(h.id)}</strong>
              {history.map((t, j) => {
                const v = t.cells[i][metric]
                return (
                  <div
                    key={j}
                    title={nodename(h.id) + ' · ' + time(t.at) + ' · ' + v + '%'}
                    style={{ background: 'rgba(48,117,232,' + (0.08 + v / 130) + ')' }}
                  >
                    {t.at < s.started ? '—' : v + '%'}
                  </div>
                )
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
      <p>
        Hourly snapshots of running allocations against installed capacity. A dash means the
        workspace had not started.
      </p>
    </section>
  )
}

function Scaling({ s, run, busy }) {
  const live = s.vms.filter((v) => v.status === 'Running')
  const [id, select] = useState(''),
    [readings, set] = useState({}),
    [threshold, limit] = useState(70)
  const template = live.find((v) => v.id === id) || live[0]
  if (!template)
    return (
      <section className="panel padded stack">
        <h2>Auto-scaling group</h2>
        <p>Start a VM to use as a template.</p>
      </section>
    )
  const group = members(s, template)
  const data = Object.fromEntries(group.map((v) => [v.id, readings[v.id] ?? 80]))
  let avg
  try {
    avg = samples(s, template, data)
  } catch {}
  return (
    <section className="panel padded stack">
      <h2>Auto-scaling group</h2>
      <p>
        Choose a template. Running VMs of the same tenant, image and size form a group. Submit
        simulated CPU readings to trigger one automatic scale-out decision.
      </p>
      <div className="duo">
        <label>
          VM template
          <select value={template.id} onChange={(e) => select(e.target.value)}>
            {live.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} · {v.tenant}
              </option>
            ))}
          </select>
        </label>
        <label>
          CPU threshold (%)
          <input
            type="number"
            min="0"
            max="100"
            value={threshold}
            onChange={(e) => limit(e.target.value === '' ? '' : +e.target.value)}
          />
        </label>
      </div>
      <div className="duo">
        {group.map((v) => (
          <label key={v.id}>
            {v.name} · CPU (%)
            <input
              type="number"
              min="0"
              max="100"
              value={data[v.id]}
              onChange={(e) =>
                set({ ...readings, [v.id]: e.target.value === '' ? '' : +e.target.value })
              }
            />
          </label>
        ))}
      </div>
      <div className="pair">
        <p>
          {avg === undefined || threshold === '' || threshold < 0 || threshold > 100
            ? 'Enter percentages from 0 to 100.'
            : 'Average ' +
              avg.toFixed(1) +
              '% · ' +
              (avg > threshold ? 'Request one new VM' : 'No scale-out needed')}
        </p>
        <Button
          kind="primary"
          disabled={
            busy || avg === undefined || threshold === '' || threshold < 0 || threshold > 100
          }
          onClick={() => run({ type: 'scale', id: template.id, readings: data, threshold })}
        >
          Submit readings
        </Button>
      </div>
    </section>
  )
}
