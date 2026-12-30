import React, { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'
import { Maximize2, Cpu, MemoryStick, Server, Boxes } from 'lucide-react'
import { hour, total, inventory, dimensions } from '../../backend/services/engine.js'

export const pad = (n) => String(n).padStart(2, '0')
export const time = (t) =>
  new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
export const money = (n) => '₹' + n.toFixed(2)
export const nodename = (id) => 'RP-' + id
export const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0)
export const colors = ['#579aff', '#ac86ff', '#33d3c0', '#f4b35b']
export const fields = ['vCPU', 'RAM']
export function Logo() {
  return (
    <span className="brand">
      <svg viewBox="0 0 36 36" width="34" height="34" fill="none">
        <path d="M1 10 18 1l17 9-17 9z" fill="#7ebfff" />
        <path d="m1 15 17 9 17-9v6l-17 9-17-9z" fill="#4285ff" />
        <path d="M1 25 18 34V24L1 15z" fill="#325bde" />
        <path d="m18 24 17-9v10l-17 9z" fill="#589dff" />
        <path d="M7 10 18 4l11 6-11 6z" fill="#497cf9" />
      </svg>
      RackPilot
    </span>
  )
}
export function Status({ value }) {
  return (
    <span className={'status ' + value}>
      <i />
      {value}
    </span>
  )
}
export function Meter({ value, color }) {
  return (
    <div className="meter">
      <div style={{ width: Math.min(value, 100) + '%', background: color }} />
    </div>
  )
}
export function Stats({ s }) {
  const running = s.vms.filter((v) => v.status === 'Running')

  return (
    <div className="stats">
      {[
        {
          icon: Boxes,
          label: 'Virtual machines',
          v: s.vms.length,
          unit: 'total',
          hint: running.length + ' running',
          value: pct(running.length, s.vms.length),
        },
        ...dimensions.map((k, i) => {
          const n = total(running, k),
            d = total(s.hosts, k),
            value = pct(n, d)
          return {
            icon: [Cpu, MemoryStick][i],
            label: ['Virtual CPU used', 'Memory used'][i],
            v: n,
            unit: ' / ' + d + (i ? ' GB' : ' vCPU'),
            hint: value + '%',
            value,
          }
        }),
        {
          icon: Server,
          label: 'Physical hosts',
          v: s.hosts.filter((h) => h.online).length,
          unit: ' / ' + s.hosts.length + ' online',
          hint: total(s.hosts, 'physicalCores') + ' cores',
          value: pct(s.hosts.filter((h) => h.online).length, s.hosts.length),
        },
      ].map(({ icon: Icon, label, v, unit, hint, value }, i) => (
        <div className="panel metric" key={label} style={{ '--accent': colors[i] }}>
          <div className="flex items-center gap-2.5">
            <span className="iconbox">
              <Icon size={17} />
            </span>
            {label}
          </div>
          <div className="metricnum">
            <b>{v}</b>
            <small>{unit}</small>
            <em>{hint}</em>
          </div>
          <Meter value={value} color={colors[i]} />
        </div>
      ))}
    </div>
  )
}
export function Resources({ h }) {
  return (
    <div className="res">
      <p>
        {h.physicalCores} physical cores · {h.cpu / h.physicalCores}× overcommit · {h.cpu} vCPU ·{' '}
        {h.ram} GB RAM
      </p>
      {dimensions.map((k, i) => (
        <div key={k}>
          <div className="pair">
            <span>{fields[i]}</span>
            <span>
              {h.used[k]} used · {h.online ? h.free[k] : 0} free / {h[k]} {i > 0 ? 'GB' : ''}
            </span>
          </div>
          <Meter value={pct(h.used[k], h[k])} color={colors[i]} />
        </div>
      ))}
    </div>
  )
}

// Each point is sampled from the log. No random or synthetic graph values.
function series(state, now, hours) {
  const result = [],
    running = new Map()
  let eventIndex = 0
  for (let i = 0; i <= 48; i++) {
    const at = now - (hours * hour * (48 - i)) / 48
    while (eventIndex < state.events.length && state.events[eventIndex].at <= at) {
      const v = state.events[eventIndex++].vm
      if (v) {
        if (v.status === 'Running') running.set(v.id, v)
        else running.delete(v.id)
      }
    }
    const active = [...running.values()]
    result.push({
      at: time(at),
      CPU: pct(total(active, 'cpu'), total(state.hosts, 'cpu')),
      RAM: pct(total(active, 'ram'), total(state.hosts, 'ram')),
    })
  }
  return result
}
export function History({ s, now }) {
  const [range, setRange] = useState(24)
  const data = useMemo(() => series(s, now, range), [s, Math.floor(now / 60000), range])
  return (
    <div className="panel chart">
      <div className="pair">
        <h2>Resource usage</h2>
        <select
          className="compact"
          aria-label="Chart time range"
          value={range}
          onChange={(e) => setRange(+e.target.value)}
        >
          {[1, 6, 12, 24].map((n) => (
            <option key={n} value={n}>
              Last {n}h
            </option>
          ))}
        </select>
      </div>
      <div className="legend">
        <span>
          <i />
          CPU
        </span>
        <span>
          <i />
          Memory
        </span>
        <small>Running VMs</small>
      </div>
      <div className="plot">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 17, bottom: 0, left: -14 }}>
            <defs>
              {['CPU', 'RAM'].map((k, i) => (
                <linearGradient key={k} id={'fill' + k} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={colors[i]} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={colors[i]} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} stroke="#263243" strokeDasharray="4 5" />
            <XAxis
              dataKey="at"
              tickLine={false}
              axisLine={false}
              tickMargin={10}
              interval="preserveStartEnd"
              minTickGap={30}
              tick={{ fill: '#8795ac', fontSize: 10 }}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tickLine={false}
              axisLine={false}
              tick={{ fill: '#8795ac', fontSize: 10 }}
              tickFormatter={(x) => x + '%'}
            />
            <Tooltip
              contentStyle={{
                background: '#141e2e',
                border: '1px solid #30415a',
                borderRadius: 10,
              }}
              formatter={(x, k) => [x + '%', k]}
            />
            {['RAM', 'CPU'].map((k, i) => (
              <Area
                key={k}
                type="monotone"
                dataKey={k}
                isAnimationActive={false}
                strokeWidth={2.2}
                stroke={colors[1 - i]}
                fill={'url(#fill' + k + ')'}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

// Isometric SVG. Connections, indicators and machine counts reflect host state.
export function Fabric({ s, open, expand, large = false, readOnly = false }) {
  const hosts = inventory(s)
  const positions = [
    [88, 126],
    [232, 60],
    [376, 126],
    [232, 194],
  ]
  return (
    <div className={'panel fabric ' + (large ? 'large' : '')}>
      <div className="pair">
        <h2>Infrastructure map</h2>
        {expand ? (
          <button className="iconbtn" title="Expand map" onClick={expand}>
            <Maximize2 size={16} />
          </button>
        ) : (
          <span className="quiet">{hosts.filter((h) => h.online).length} online</span>
        )}
      </div>
      <svg viewBox="0 0 464 260" className="map" aria-label="Host network">
        <defs>
          <pattern id="grid" patternUnits="userSpaceOnUse" width="36" height="18">
            <path
              d="M0 9 18 0 36 9 18 18Z"
              fill="none"
              stroke="#3d5b92"
              strokeWidth=".6"
              opacity=".38"
            />
          </pattern>
          <radialGradient id="aura">
            <stop stopColor="#244887" stopOpacity=".52" />
            <stop offset="1" stopColor="#101724" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="lid" x2=".85" y2="1">
            <stop stopColor="#506caa" />
            <stop offset="1" stopColor="#1a2d54" />
          </linearGradient>
          <linearGradient id="left">
            <stop stopColor="#304777" />
            <stop offset="1" stopColor="#182d52" />
          </linearGradient>
          <linearGradient id="right">
            <stop stopColor="#172844" />
            <stop offset="1" stopColor="#223963" />
          </linearGradient>
          <filter id="light" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>
        <ellipse cx="232" cy="132" rx="227" ry="145" fill="url(#aura)" />
        <rect width="464" height="260" fill="url(#grid)" />
        {hosts.map((h, i) => {
          const [x, y] = positions[i] || positions[0]
          const d = 'M' + x + ' ' + y + ' L232 126'
          return (
            <g key={h.id}>
              <path
                d={d}
                stroke={h.online ? '#356ddd' : '#db4855'}
                strokeWidth="3"
                filter="url(#light)"
              />
              <path d={d} stroke={h.online ? '#629eff' : '#ff7180'} strokeWidth="1.6" />
              {h.online && (
                <circle r="2.2" fill="#c4ebff">
                  <animateMotion dur={2 + i / 4 + 's'} path={d} repeatCount="indefinite" />
                </circle>
              )}
            </g>
          )
        })}
        <g transform="translate(232,123)">
          <path d="M-25 0 0-13 25 0 0 13Z" fill="#3060eb" stroke="#8acfff" />
          <path d="M-12 0 0-6 12 0 0 6Z" fill="#ceffff" filter="url(#light)" />
          <path d="M-8 0 0-4 8 0 0 4Z" fill="#e6ffff" />
        </g>
        {hosts.map((h, i) => {
          const [x, y] = positions[i] || positions[0],
            accent = !h.online ? '#ff566f' : ['#62b1ff', '#a694ff', '#50dfd2', '#579aff'][i % 4]
          return (
            <g
              key={h.id}
              transform={'translate(' + x + ',' + y + ')'}
              role={readOnly ? undefined : 'button'}
              aria-label={nodename(h.id) + ' ' + (h.online ? 'online' : 'offline')}
              tabIndex={readOnly ? undefined : 0}
              onKeyDown={(e) => {
                if (!readOnly && e.key === 'Enter') open(h)
              }}
              onClick={() => !readOnly && open(h)}
              className={readOnly ? '' : 'rack'}
            >
              <rect x="-48" y="-54" width="96" height="77" fill="transparent" />
              <path d="M-45 0 0-22 45 0 0 22Z" fill={accent} opacity=".38" filter="url(#light)" />
              <path d="M-44 0 0-22 44 0 0 22Z" fill="#12213a" stroke={accent} opacity=".8" />
              {[0, -11, -22].map((d) => (
                <g transform={'translate(0,' + (d - 4) + ')'} key={d}>
                  <path
                    d="M-35-9 0 8 35-9 0-26Z"
                    fill="url(#lid)"
                    stroke="#6f89bd"
                    strokeWidth=".8"
                  />
                  <path
                    d="M-35-9 0 8V17L-35 0Z"
                    fill="url(#left)"
                    stroke="#496599"
                    strokeWidth=".65"
                  />
                  <path
                    d="M0 8 35-9V0L0 17Z"
                    fill="url(#right)"
                    stroke="#415e92"
                    strokeWidth=".65"
                  />
                  <path d="M-30-2.5 -8 8" stroke={accent} strokeWidth="2" strokeLinecap="round" />
                  <path d="m8 8 13-6" stroke="#09192d" strokeWidth="3" />
                  <circle cx="29" cy="-1.5" r="1.55" fill={h.online ? '#50f4bc' : '#ff6973'} />
                </g>
              ))}
              <path d="m-11-35 11-5 11 5-11 5z" fill={accent} opacity=".85" />
              <g
                transform={
                  'translate(' +
                  (i === 1 ? 87 : i === 3 ? -87 : 0) +
                  ',' +
                  (i === 1 ? -24 : i === 3 ? 3 : 38) +
                  ')'
                }
              >
                <rect
                  x="-46"
                  y="-12"
                  rx="6"
                  width="92"
                  height="24"
                  fill="#111c30"
                  stroke="#334865"
                />
                <circle cx="-34" r="3.2" fill={h.online ? '#3ce0a4' : '#ff6d7d'} />
                <text x="-26" y="4" fill="#dce8ff" fontSize="11" fontWeight="600">
                  {nodename(h.id)}
                </text>
                <text x="16" y="4" fill={accent} fontSize="10">
                  {h.machines.length} vm
                </text>
              </g>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
