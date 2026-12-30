import React, { useEffect, useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  LayoutDashboard,
  Boxes,
  Server,
  Network,
  ArrowLeftRight,
  Users,
  Receipt,
  FlaskConical,
  History as Log,
  Settings,
  ChevronRight,
  Menu,
  X,
  LogIn,
  LogOut,
  Plus,
  RotateCcw,
  ChevronsUpDown,
  Check,
  AlertTriangle,
  PanelLeft,
  RefreshCw,
} from 'lucide-react'
import { motion } from 'framer-motion'
import { invoice, total, dimensions } from '../../backend/services/engine.js'
import { sandbox, offline, loadDemo, demoAction, request, sendCommand } from './session'
import { Button, Modal, MachineTable, HostList, Events, Lab, Billing } from './controls'
import { Logo, Status, Stats, Fabric, History, money } from './visuals'
import './style.css'

const pages = {
  Overview: [
    LayoutDashboard,
    'Overview',
    'Monitor your virtual infrastructure and resource usage.',
  ],
  Machines: [Boxes, 'Virtual machines', 'Manage your compute instances and their lifecycle.'],
  Hosts: [
    Server,
    'Physical servers',
    'Inspect physical and virtual capacity, then test a host failure.',
  ],
  Topology: [Network, 'Infrastructure map', 'Select a server to inspect its machines.'],
  Migrations: [ArrowLeftRight, 'Migration centre', 'Choose a machine to move between hosts.'],
  Tenants: [Users, 'Tenants', 'Manage billing groups on the shared cluster.'],
  Billing: [Receipt, 'Billing & usage', 'Review time-based charges from the event log.'],
  Lab: [FlaskConical, 'Cloud optimiser', 'Plan consolidation and try changes safely.'],
  History: [Log, 'Activity log', 'Review events and replay point-in-time snapshots.'],
  Settings: [Settings, 'Settings', 'Inspect account, pricing and simulation rules.'],
}
const groups = [
  ['Infrastructure', 'Overview', 'Machines', 'Hosts', 'Topology', 'Migrations'],
  ['Management', 'Tenants', 'Billing', 'Lab', 'History'],
  ['System', 'Settings'],
]
function App() {
  const [s, set] = useState(loadDemo),
    [user, setUser] = useState(sandbox),
    [token, auth] = useState(null)
  const [page, setPage] = useState('Overview'),
    [modal, show] = useState(null),
    [drawer, slide] = useState(false),
    [mini, collapse] = useState(false)
  const [busy, working] = useState(false),
    [error, fail] = useState(''),
    [toast, say] = useState(null),
    [clock, tick] = useState(Date.now())
  const offset = useRef(0),
    timer = useRef(null),
    lastRequest = useRef(0)
  const demo = user.key === 'demo',
    scope = user.scope
  const now = clock + offset.current
  const props = { s, now, user, open, run, go, busy, scope }
  function go(p) {
    setPage(p)
    slide(false)
    open(null)
    window.scrollTo(0, 0)
  }
  function open(x) {
    fail('')
    show(x)
  }
  function message(text, problem = false) {
    clearTimeout(timer.current)
    say({ text, problem, move: text.includes(' moved from RP-') })
    timer.current = setTimeout(() => say(null), problem ? 7000 : 3800)
  }
  function accept(result) {
    offset.current = result.now - Date.now()
    tick(Date.now())
    setUser(result.user)
    set(result.state)
  }
  function logout() {
    lastRequest.current++
    auth(null)
    offset.current = 0
    setUser(sandbox)
    set(loadDemo())
    go('Overview')
  }
  async function refresh(silent = false) {
    if (!token) return
    const id = ++lastRequest.current
    try {
      const data = await request('state', token)
      if (id === lastRequest.current) {
        if (data.state.revision !== s.revision) accept(data)
        if (!silent) message('Workspace refreshed')
      }
    } catch (e) {
      if (id !== lastRequest.current) return
      if (e.status === 401) logout()
      message(e.message, true)
    }
  }
  useEffect(() => {
    const cycle = setInterval(() => tick(Date.now()), 1000)
    const esc = (e) => {
      if (e.key === 'Escape' && !busy) {
        open(null)
        slide(false)
      }
    }
    window.addEventListener('keydown', esc)
    return () => {
      clearInterval(cycle)
      window.removeEventListener('keydown', esc)
    }
  }, [busy])
  useEffect(() => {
    if (!token || busy || modal) return
    const id = setInterval(() => {
      if (!document.hidden) refresh(true)
    }, 20000)
    return () => clearInterval(id)
  }, [token, busy, modal, s])
  async function login(username, password) {
    working(true)
    fail('')
    try {
      const result = await request('login', null, {
        username: username.trim().toLowerCase(),
        password,
      })
      const data = await request('state', result.token)
      auth(result.token)
      accept(data)
      go('Overview')
      message('Signed in to ' + data.user.name)
    } catch (e) {
      fail(e.message)
    } finally {
      working(false)
    }
  }
  async function run(command) {
    if (busy) return
    ++lastRequest.current
    working(true)
    fail('')
    try {
      let next
      if (demo) {
        next = demoAction(s, command)
        set(next)
      } else {
        const result = await sendCommand(token, s.revision, command)
        accept(result)
        next = result.state
      }
      const events = next.events.slice(s.events.length)
      const n = (type) => events.filter((e) => e.type === type).length
      const note =
        command.type === 'reset'
          ? 'Sample workspace restored'
          : command.type === 'fail'
            ? n('recover') + ' recovered · ' + n('stranded') + ' stranded'
            : command.type === 'optimise'
              ? n('move') + (n('move') === 1 ? ' machine moved' : ' machines moved')
              : (command.type === 'scale' ? events.at(-1) : events[0])?.detail ||
                'Workspace updated'
      tick(Date.now())
      open(null)
      message(note)
    } catch (e) {
      if (e.status === 401) {
        logout()
        message(e.message, true)
      } else {
        if (e.status === 409 && token) await refresh(true)
        if (modal) fail(e.message)
        else message(e.message, true)
      }
    } finally {
      working(false)
    }
  }
  const visible = (p) =>
    !scope || !['Hosts', 'Topology', 'Lab', 'Tenants', 'Migrations'].includes(p)
  const title = pages[page][1]
  const openHost = (h) => open({ type: 'host', id: h.id })
  const acct = demo ? 'Demo operator' : user.name
  const profile = s.profile
  const online = s.hosts.filter((h) => h.online).length
  const dashboard = (
    <>
      <Stats s={s} />
      <div className={scope ? '' : 'panes'}>
        <History {...props} />
        {!scope && <Fabric s={s} open={openHost} expand={() => go('Topology')} />}
      </div>
      <MachineTable {...props} short />
    </>
  )
  const display = () => {
    switch (page) {
      case 'Overview':
        return dashboard
      case 'Machines':
      case 'Migrations':
        return <MachineTable key={page} {...props} moveOnly={page === 'Migrations'} />
      case 'Topology':
        return (
          <>
            <Fabric s={s} open={openHost} large />
            <HostList {...props} />
          </>
        )
      case 'Hosts':
        return <HostList {...props} />
      case 'Lab':
        return <Lab {...props} />
      case 'History':
        return <Events {...props} />
      case 'Billing':
        return <Billing {...props} />
      case 'Tenants':
        return (
          <div className="grid2">
            {s.tenants.map((t) => (
              <div className="panel padded stack" key={t}>
                <h2>
                  <Users size={18} />
                  {t}
                </h2>
                <div className="pair">
                  <p>{s.vms.filter((v) => v.tenant === t).length} machines</p>
                  <strong>
                    {money(
                      total(
                        invoice(s, now).filter((v) => v.tenant === t),
                        'cost',
                      ),
                    )}
                  </strong>
                </div>
              </div>
            ))}
          </div>
        )
      case 'Settings':
        return (
          <div className="grid2">
            <div className="panel padded stack">
              <h2>Workspace</h2>
              <div className="box">
                <div className="pair">
                  Account<strong>{acct}</strong>
                </div>
                <div className="pair">
                  Data source<strong>{demo ? 'Browser demo' : 'Server'}</strong>
                </div>
                <div className="pair">
                  Role<strong>{scope || 'Operator'}</strong>
                </div>
              </div>
              <p>
                {demo
                  ? 'Sample data is stored in this browser when local storage is available.'
                  : user.key === 'evaluation'
                    ? 'This evaluator workspace is isolated from the operator cluster.'
                    : 'Your server retains this workspace after sign-out.'}
              </p>
              {!offline && (
                <Button onClick={() => (demo ? open({ type: 'login' }) : logout())}>
                  {demo ? 'Sign in to server' : 'Sign out'}
                </Button>
              )}
              {user.key !== 'main' && (
                <Button icon={RotateCcw} onClick={() => open({ type: 'reset' })}>
                  Reset demo
                </Button>
              )}
            </div>
            <div className="panel padded stack">
              <h2>{profile.label}</h2>
              <p>
                {profile.hosts.length} hosts · {profile.hosts[0].physicalCores} cores each ·{' '}
                {profile.overcommit}× CPU overcommit · {profile.hosts[0].ram} GB RAM per host
              </p>
              <div className="box">
                {dimensions.map((k, i) => (
                  <div className="pair" key={k}>
                    {['vCPU', 'RAM per GB'][i]}
                    <strong>{money(profile.rates[k])}/h</strong>
                  </div>
                ))}
                <div className="pair">
                  Active policy<strong>{s.policy}</strong>
                </div>
              </div>
              {!scope && (
                <label>
                  Placement policy
                  <select
                    disabled={busy}
                    value={s.policy}
                    onChange={(e) => run({ type: 'policy', policy: e.target.value })}
                  >
                    {profile.policies.map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
              )}
              <p>
                Stopping a machine releases its CPU and RAM. Only running time is billed. A restart
                tries its original host first.
              </p>
            </div>
          </div>
        )
    }
  }
  return (
    <div className={'shell ' + (drawer ? 'show ' : '') + (mini ? 'mini' : '')}>
      {drawer && (
        <button aria-label="Dismiss menu" className="scrim" onClick={() => slide(false)} />
      )}
      <aside>
        <div className="brandwrap">
          <Logo />
          <button className="mobile iconbtn" onClick={() => slide(false)}>
            <X size={20} />
          </button>
        </div>
        <nav>
          {groups.map(([group, ...links]) => (
            <div className="group" key={group}>
              <h3>{group}</h3>
              {links.filter(visible).map((k) => {
                const [Icon, label] = pages[k]
                return (
                  <button key={k} onClick={() => go(k)} className={page === k ? 'active' : ''}>
                    <Icon size={17.5} />
                    {label}
                    {k === 'Machines' && <small>{s.vms.length}</small>}
                  </button>
                )
              })}
            </div>
          ))}
        </nav>
        <div className="asidebottom">
          <button className="cluster" onClick={() => go('Settings')}>
            <span>
              <i /> {demo ? 'Demo cluster' : 'Server cluster'}
            </span>
            <small>
              {online} of {s.hosts.length} hosts online
            </small>
          </button>
          <button className="account" onClick={() => go('Settings')}>
            <b>{demo ? 'DO' : user.name.slice(0, 2).toUpperCase()}</b>
            <div>
              {acct}
              <small>{scope || 'Administrator'}</small>
            </div>
            <ChevronsUpDown size={15} />
          </button>
        </div>
      </aside>
      <main>
        <header>
          <div className="crumb">
            <button className="iconbtn mobile" aria-label="Menu" onClick={() => slide(true)}>
              <Menu size={20} />
            </button>
            <button
              className="iconbtn desktop"
              aria-label="Toggle sidebar"
              onClick={() => collapse(!mini)}
            >
              <PanelLeft size={17} />
            </button>
            <span className="divider desktop" />
            <span className="desktop">Console</span>
            <ChevronRight className="desktop" size={14} />
            <strong>{title}</strong>
          </div>
          <div className="flex items-center gap-3">
            <span className="scope">
              <i />
              {demo ? 'Local demo' : scope || user.name}
            </span>
            {demo ? (
              <button
                className="iconbtn"
                aria-label="Reset demo"
                title="Reset demo"
                onClick={() => open({ type: 'reset' })}
              >
                <RotateCcw size={16} />
              </button>
            ) : (
              <button className="iconbtn" title="Refresh" onClick={() => refresh()}>
                <RefreshCw size={16} />
              </button>
            )}
            {!offline && (
              <Button
                icon={demo ? LogIn : LogOut}
                onClick={() => (demo ? open({ type: 'login' }) : logout())}
              >
                {demo ? 'Sign in' : 'Sign out'}
              </Button>
            )}
          </div>
        </header>
        <div className="content">
          <div className="pair top">
            <div>
              <h1>{title}</h1>
              <p>
                {scope && page === 'Overview'
                  ? 'Your running VMs as a share of installed capacity.'
                  : pages[page][2]}
              </p>
            </div>
            {['Overview', 'Machines', 'Tenants'].includes(page) && (
              <Button
                kind="primary"
                icon={Plus}
                onClick={() => open({ type: page === 'Tenants' ? 'tenant' : 'create' })}
              >
                {page === 'Tenants' ? 'Add tenant' : 'Create VM'}
              </Button>
            )}
          </div>
          <motion.div
            key={page}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="bodygrid"
          >
            {display()}
          </motion.div>
          <footer>
            RackPilot · IaaS simulator{' '}
            <button onClick={() => go('Settings')}>{profile.label}</button>
          </footer>
        </div>
      </main>
      {modal && (
        <Modal key={modal.type + modal.id} {...props} modal={modal} login={login} error={error} />
      )}
      {toast && (
        <motion.div
          role="status"
          animate={{ y: 0, opacity: 1 }}
          initial={{ y: 8, opacity: 0 }}
          className={'toast ' + (toast.problem ? 'bad' : '')}
        >
          {toast.move && (
            <span className="transfer">
              <Boxes size={15} />
            </span>
          )}
          {toast.problem ? <AlertTriangle size={17} /> : <Check size={17} />}
          {toast.text}
          <button onClick={() => say(null)}>
            <X size={15} />
          </button>
        </motion.div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
