import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowDownRight,
  ArrowUpRight,
  Monitor,
  Maximize,
  Minimize,
  Copy,
  CarFront,
  ScanLine,
} from 'lucide-react'
import { Heading, useSession } from './ui'
import api, { message } from './services/api'
import './gate-board.css'

const directions = ['entry', 'exit']
const publicCamera = window.location.protocol === 'https:'
const refreshMs = Math.min(15, Math.max(3, Number(import.meta.env.VITE_GATE_POLL_SECONDS) || 4)) * 1000
const instructions = publicCamera
  ? 'Scan with your phone camera or ParkNear'
  : 'Scan with the ParkNear driver scanner'

// Poll one snapshot per page. Never refresh by blindly replacing a live ticket.
function useGates(parkingId, direction, key) {
  const [state, set] = useState({})
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const controller = new AbortController()
    const clock = setInterval(() => tick(Date.now()), 1000)
    let timer
    const screen = parkingId != null
    async function load() {
      let delay = refreshMs
      try {
        const { data } = await api.post(
          screen ? '/gates/screen' : '/gates/board',
          screen ? { parkingId, direction, key } : {},
          { signal: controller.signal, timeout: 9000 },
        )
        if (controller.signal.aborted) return
        const offset = data.now - Date.now()
        set({ rows: screen ? [data.data] : data.data, offset })
        tick(Date.now())
        const earliest = Math.min(
          ...(screen ? [data.data] : data.data).flatMap((p) =>
            Object.values(p.codes).map((t) => t.expires),
          ),
        )
        delay = Math.min(delay, Math.max(250, earliest - data.now + 100))
      } catch (e) {
        if (controller.signal.aborted) return
        const status = e.response?.status
        if (status === 400 || status === 403 || status === 401) {
          set({
            error: screen ? 'Display unavailable. Ask staff to open a new screen link.' : message(e),
          })
          return
        }
        set({ error: 'Waiting for ParkNear. Reconnecting…' })
        delay = status === 429 ? 30000 : 5000
      }
      timer = setTimeout(load, delay)
    }
    load()
    return () => {
      controller.abort()
      clearTimeout(timer)
      clearInterval(clock)
    }
  }, [parkingId, direction, key])
  return { ...state, now: now + (state.offset || 0) }
}

function QrImage({ ticket, label, now }) {
  const [image, set] = useState(null)
  const code = ticket.code
  useEffect(() => {
    let current = true
    const payload = publicCamera ? window.location.origin + '/scan#' + code : code
    import('qrcode')
      .then(({ default: QR }) =>
        QR.toDataURL(payload, {
          width: 720,
          margin: 4,
          errorCorrectionLevel: 'M',
          color: { dark: '#10243f' },
        }),
      )
      .then((src) => {
        if (current) set({ code, src })
      })
      .catch(() => {
        if (current) set({ code, error: true })
      })
    return () => {
      current = false
    }
  }, [code])
  const ready = image?.code === code && ticket.expires > now
  return (
    <div className="board-qr">
      {ready && image.src ? (
        <img alt={label} src={image.src} data-ticket={ticket.id} />
      ) : (
        <span role="status">{ready && image.error ? 'Reload to retry' : 'Refreshing…'}</span>
      )}
    </div>
  )
}
function Timer({ ticket, now }) {
  const left = Math.max(0, Math.ceil((ticket.expires - now) / 1000))
  return (
    <span className="board-timer">
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </span>
  )
}
function Direction({ direction }) {
  const entry = direction === 'entry'
  const Icon = entry ? ArrowDownRight : ArrowUpRight
  return (
    <span className={'board-dir ' + direction}>
      <Icon size={18} />
      {entry ? 'Entry' : 'Exit'}
    </span>
  )
}

function GateTile({ site, direction, now }) {
  const ticket = site.codes[direction]
  const [notice, set] = useState('')
  const url = '/gate-screen/' + site.id + '/' + direction + '#' + ticket.displayKey
  const label = site.name + ' ' + direction
  useEffect(() => set(''), [url])
  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.origin + url)
      set('Link copied')
    } catch {
      set('manual')
    }
  }
  return (
    <div className="board-tile">
      <div className="between">
        <Direction direction={direction} />
        <Timer ticket={ticket} now={now} />
      </div>
      <a href={url} target="_blank" rel="noreferrer" aria-label={'Open ' + label + ' screen'}>
        <QrImage label={label + ' QR'} ticket={ticket} now={now} />
        <span>
          <Monitor size={15} />
          Open screen
        </span>
      </a>
      <button type="button" onClick={copy} aria-label={'Copy ' + label + ' display link'}>
        <Copy size={13} />
        {notice === 'Link copied' ? notice : 'Copy screen link'}
      </button>
      {notice === 'manual' && (
        <input
          readOnly
          aria-label={label + ' display link'}
          value={window.location.origin + url}
          onFocus={(e) => e.target.select()}
        />
      )}
    </div>
  )
}

export function GateBoard() {
  const { user } = useSession()
  const { rows, error, now } = useGates()
  const [area, choose] = useState('')
  const areas = [...new Set(rows?.map((s) => s.area))]
  const selected = areas.includes(area) ? area : ''
  const visible = rows?.filter((s) => !selected || s.area === selected)
  return (
    <main className="wrap page board-page">
      <Heading tag={user.role + ' · Demo'} title="QR dashboard">
        <Link to={'/' + user.role + '/dashboard'}>
          <ArrowLeft size={16} /> Dashboard
        </Link>
      </Heading>
      <section className="board-intro">
        <Monitor size={26} />
        <div>
          <h3>One screen per gate</h3>
          <p>
            Open the entry or exit screen here, or copy its private link to the display at that gate.
            Keep this staff session signed in. Sign out to disconnect its screens.
          </p>
        </div>
        <Link to={'/' + user.role + '/gates'}>
          Manual codes <ArrowUpRight size={16} />
        </Link>
      </section>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : !rows ? (
        <p role="status">Loading gate screens…</p>
      ) : !rows.length ? (
        <p>No eligible parking locations assigned.</p>
      ) : (
        <>
          <div className="between board-filter">
            <div>
              {['', ...areas].map((name) => (
                <button key={name} aria-pressed={selected === name} onClick={() => choose(name)}>
                  {name || 'All areas'}
                </button>
              ))}
            </div>
            <small>
              {visible.length} {visible.length === 1 ? 'location' : 'locations'} · {visible.length * 2}{' '}
              codes · Auto-refresh on use or expiry
            </small>
          </div>
          <div className="board-grid">
            {visible.map((p) => (
              <article className="panel board-site" key={p.id} data-site={p.id}>
                <div className="between">
                  <span className="eyebrow">{p.area}</span>
                  <span className={'board-count ' + (!p.available_slots ? 'sold' : '')}>
                    {p.available_slots
                      ? p.available_slots + ' / ' + p.total_slots + ' free'
                      : 'Full · Entry paused'}
                  </span>
                </div>
                <h2>{p.name}</h2>
                <div className="board-pair">
                  {directions.map((d) => (
                    <GateTile key={d} site={p} direction={d} now={now} />
                  ))}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </main>
  )
}

export function GateScreen() {
  const { parkingId, direction } = useParams()
  const key = useLocation().hash.slice(1)
  const { rows, error, now } = useGates(parkingId, direction, key)
  const [full, setFull] = useState(false)
  const [hint, setHint] = useState('')
  const site = rows?.[0]
  useEffect(() => {
    const toggle = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', toggle)
    return () => document.removeEventListener('fullscreenchange', toggle)
  }, [])
  useEffect(() => {
    if (site) document.title = site.name + ' · ' + direction.toUpperCase() + ' | ParkNear'
  }, [site?.name, direction])
  async function fullscreen() {
    try {
      if (full) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setHint('Use browser full screen')
    }
  }
  if (!site)
    return (
      <main className="gate-screen">
        <p role="status">{error || 'Connecting to ParkNear…'}</p>
      </main>
    )
  const ticket = site.codes[direction]
  const paused = direction === 'entry' && !site.available_slots
  return (
    <main className={'gate-screen ' + direction}>
      <div className="screen-info">
        <div className="screen-brand">
          <CarFront size={24} />
          Park<em>Near</em>
          <small>Demo</small>
        </div>
        <Direction direction={direction} />
        <h1>{site.name}</h1>
        <p>
          {site.area} · {site.available_slots} spaces free
        </p>
        <div className={'screen-instruction ' + (paused ? 'paused' : '')}>
          <ScanLine size={20} />
          {paused ? 'Parking full · Wait for a space' : instructions}
        </div>
      </div>
      <div className="screen-code">
        <QrImage label={site.name + ' ' + direction + ' QR'} ticket={ticket} now={now} />
        <div>
          Single use · Next QR in <Timer ticket={ticket} now={now} />
        </div>
      </div>
      {document.fullscreenEnabled && (
        <button
          className="screen-expand"
          onClick={fullscreen}
          aria-label={full ? 'Exit full screen' : 'Full screen'}
        >
          {hint || (full ? <Minimize size={18} /> : <Maximize size={18} />)}
        </button>
      )}
    </main>
  )
}
