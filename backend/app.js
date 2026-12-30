import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import { rateLimit } from 'express-rate-limit'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { randomBytes } from 'node:crypto'
import { apply, initial, Issue, invoice, inventory, total } from './services/engine.js'
import { stale } from './storage.js'

import { variant } from './services/variant.js'
import { execFileSync } from 'node:child_process'
function revisionOf(env) {
  if (/^[a-f0-9]{40}$/i.test(env.RENDER_GIT_COMMIT || '')) return env.RENDER_GIT_COMMIT.slice(0, 7)
  try {
    return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return 'uncommitted'
  }
}
const scopes = {
  operator: null,
  evaluator: null,
  cse: 'CSE Department',
  ai: 'AI Lab',
  robotics: 'Robotics Club',
}
export function settings(env) {
  const prod = env.NODE_ENV === 'production' || !!env.RENDER
  const secret = env.JWT_SECRET || (!prod && randomBytes(48).toString('hex'))
  if (prod && (!env.MONGODB_URI || !secret || secret.length < 32))
    throw Error('Set MONGODB_URI and a random JWT_SECRET of at least 32 characters.')
  const passwords = {}
  for (const key of Object.keys(scopes)) {
    const value =
      env[key.toUpperCase() + '_PASSWORD'] || (!prod && randomBytes(12).toString('base64url'))
    if (!value && scopes[key]) continue
    if (prod && (!value || value.length < 12))
      throw Error('Set a private ' + key.toUpperCase() + '_PASSWORD of at least 12 characters.')
    if (Buffer.byteLength(value) > 72) throw Error('Use passwords up to 72 bytes.')
    passwords[key] = value
  }
  if (new Set(Object.values(passwords)).size !== Object.values(passwords).length)
    throw Error('Use a different password for each account.')
  return {
    prod,
    secret,
    passwords,
    origin: env.FRONTEND_URL?.replace(/\/$/, '') || 'http://localhost:5173',
    commit: revisionOf(env),
    database: env.MONGODB_URI ? 'mongodb' : 'file',
  }
}
export async function makeApp(store, config) {
  const app = express()
  app.disable('x-powered-by')
  if (config.prod) app.set('trust proxy', 1)
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
  app.use(cors({ origin: config.origin }))
  app.use(express.json({ limit: '10kb' }))
  const hashes = new Map()
  for (const [key, value] of Object.entries(config.passwords))
    hashes.set(key, await bcrypt.hash(value, 10))
  app.get('/health', async (req, res) => {
    res.set('Cache-Control', 'no-store')
    const build = { roll_no: variant.roll_no, problem: variant.problem, commit: config.commit }
    try {
      await store.ping()
      res.json({ ...build, status: 'ok', service: 'rackpilot', storage: config.database })
    } catch {
      res.status(503).json({ ...build, status: 'unavailable' })
    }
  })
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.post(
    '/api/login',
    rateLimit({
      windowMs: 60000,
      limit: 15,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Wait a minute before trying again.' },
    }),
    async (req, res) => {
      const { username, password } = req.body ?? {}
      const good =
        typeof password === 'string' &&
        Buffer.byteLength(password) <= 72 &&
        (await bcrypt.compare(password, hashes.get(username) ?? hashes.get('operator')))
      if (!good || !hashes.has(username)) throw new Issue('Check your username and password.', 401)
      const token = jwt.sign({ sub: username }, config.secret, {
        algorithm: 'HS256',
        expiresIn: '4h',
        issuer: 'rackpilot',
      })
      res.json({ token })
    },
  )
  app.use('/api', (req, res, next) => {
    try {
      const token = req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]
      const { sub } = jwt.verify(token, config.secret, {
        algorithms: ['HS256'],
        issuer: 'rackpilot',
      })
      if (!hashes.has(sub)) throw new Error()
      req.user = { name: sub, scope: scopes[sub], key: sub === 'evaluator' ? 'evaluation' : 'main' }
      next()
    } catch {
      next(new Issue('Sign in again to access this workspace.', 401))
    }
  })
  function display(res, state, user, extra = {}) {
    if (user.scope) {
      state = {
        ...state,
        tenants: [user.scope],
        events: state.events
          .filter((e) => e.tenant === user.scope)
          .map((e, i) => ({ ...e, seq: i + 1 })),
        vms: state.vms.filter((v) => v.tenant === user.scope),
      }
    }
    res.json({ ...extra, state, user, now: Date.now() })
  }
  app.get('/api/state', async (req, res) => display(res, await store.read(req.user.key), req.user))

  app.get('/api/hosts', async (req, res) => {
    if (req.user.scope) throw new Issue('Operator access required.', 403)
    const s = await store.read(req.user.key)
    res.json({
      revision: s.revision,
      policy: s.policy,
      overcommit: s.profile.overcommit,
      hosts: inventory(s),
    })
  })
  app.get('/api/tenants/:id/bill', async (req, res) => {
    const { key, scope } = req.user
    const tenant = req.params.id
    if (scope && scope !== tenant) throw new Issue('Access denied.', 403)
    const state = await store.read(key)
    if (!state.tenants.includes(tenant)) throw new Issue('Tenant not found.', 404)
    const at = Date.now()
    const items = invoice(state, at).filter((v) => v.tenant === tenant)
    res.json({ tenant, at, currency: 'INR', items, total: Number(total(items, 'cost').toFixed(2)) })
  })

  // REST routes and UI commands share the same authorisation, engine and CAS save.
  async function mutate(req, res, command, rest = false) {
    const { key, scope } = req.user
    let state = await store.read(key)
    const revision = req.body?.revision ?? (rest ? state.revision : undefined)
    if (state.revision !== revision) throw stale()
    if (command?.type === 'reset') {
      if (key !== 'evaluation')
        throw new Issue('Only the evaluator can reset a sample workspace.', 403)
      state = initial(true)
    } else apply(state, command, Date.now(), scope)
    if (state.events.length > 4000)
      throw new Issue('Log limit reached. Export records and archive this workspace.')
    state.revision = revision + 1
    await store.save(key, state, revision)
    if (rest && command.type === 'create') res.status(201)
    display(
      res,
      state,
      req.user,
      rest ? { vm: state.events.at(-1).vm, revision: state.revision } : {},
    )
  }
  app.post('/api/actions', (req, res) => mutate(req, res, req.body?.command))
  app.post('/api/vms', (req, res) => {
    const b = req.body ?? {}
    if (b.host || b.strategy)
      throw new Issue('Use the active placement policy. Do not supply host or strategy.')
    return mutate(
      req,
      res,
      {
        type: 'create',
        name: b.name,
        tenant: b.tenant ?? req.user.scope,
        os: b.os ?? b.image,
        cpu: b.cpu ?? b.vcpu,
        ram: b.ram ?? b.ramGB,
      },
      true,
    )
  })
  app.patch('/api/vms/:id', (req, res) => {
    const { action, host, targetHost } = req.body ?? {}
    if (!['start', 'stop', 'restart', 'migrate', 'terminate'].includes(action))
      throw new Issue('Unknown VM action.')
    return mutate(
      req,
      res,
      { type: action === 'migrate' ? 'move' : action, id: req.params.id, host: host ?? targetHost },
      true,
    )
  })
  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API route.' }))
  app.use(express.static('frontend/dist'))
  app.use((err, req, res, next) => {
    const status =
      err instanceof Issue
        ? err.status
        : err.type === 'entity.parse.failed'
          ? 400
          : err.type === 'entity.too.large'
            ? 413
            : 500
    res.status(status).json({
      error:
        err instanceof Issue
          ? err.message
          : status === 500
            ? 'Storage unavailable. Try again shortly.'
            : 'Invalid JSON request.',
    })
  })
  return app
}
