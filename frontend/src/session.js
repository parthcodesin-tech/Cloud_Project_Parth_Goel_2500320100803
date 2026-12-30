import { initial, apply } from '../../backend/services/engine.js'
export const offline = import.meta.env.MODE === 'standalone'
const endpoint = import.meta.env.VITE_API_URL?.replace(/\/$/, '') || ''
export const sandbox = { name: 'Demo operator', scope: null, key: 'demo' }
const key = 'rackpilot.nimbuslab.v2'
export function loadDemo() {
  try {
    const raw = localStorage.getItem(key)
    if (raw) return JSON.parse(raw)
  } catch {}
  return initial(true)
}
export function demoAction(state, command) {
  const next = command.type === 'reset' ? initial(true) : apply(structuredClone(state), command)
  next.revision = state.revision + 1
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {}
  return next
}
export async function request(route, token, data, method) {
  const response = await fetch(endpoint + '/api/' + route, {
    method: method || (data ? 'POST' : 'GET'),
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(data ? { 'Content-Type': 'application/json' } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(85000),
  })
  let json
  try {
    json = await response.json()
  } catch {
    throw new Error('Could not reach the API. Check the server URL and retry.')
  }
  if (!response.ok) {
    const error = new Error(json.error || 'Request failed.')
    error.status = response.status
    throw error
  }
  return json
}

export function sendCommand(token, revision, command) {
  const { type, id, ...params } = command
  if (type === 'create') return request('vms', token, { revision, ...params })
  if (['stop', 'start', 'restart', 'move', 'terminate'].includes(type))
    return request(
      'vms/' + id,
      token,
      { revision, action: type === 'move' ? 'migrate' : type, ...params },
      'PATCH',
    )
  return request('actions', token, { revision, command })
}
