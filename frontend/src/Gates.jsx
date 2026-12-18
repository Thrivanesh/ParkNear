import { useState, useEffect, useRef } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { QrCode, ScanLine, Download, Copy, CarFront, CircleCheck } from 'lucide-react'
import { useSession, Heading, Loading, Notice, time, asObject } from './ui'
import api, { useData, message } from './services/api'
import ScanInput, { gateCode } from './ScanInput'
import './gates.css'

export function ScanLink({ compact = false }) {
  return (
    <Link to="/scan" className={compact ? '' : 'btn green'}>
      <ScanLine size={18} />
      Scan gate QR
    </Link>
  )
}

function Countdown({ expires }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [])
  const seconds = Math.ceil((expires - now) / 1000)
  return seconds > 0 ? (
    <small>Single use · expires in {seconds}s</small>
  ) : (
    <p className="warning">Expired. Request a new QR.</p>
  )
}

function Ticket({ ticket }) {
  const [state, setState] = useState('')
  const [copy, setCopy] = useState('')
  useEffect(() => {
    let timer
    const controller = new AbortController()
    async function poll() {
      try {
        const { data } = await api.get('/gates/sites', { signal: controller.signal })
        const site = data.data.find((s) => s.id === ticket.parkingId)
        if (site?.[ticket.direction] !== ticket.id)
          return setState('Code used, expired or replaced. Generate a new QR for the next vehicle.')
        setState('')
      } catch {
        if (controller.signal.aborted) return
        setState('Cannot check this code. Reconnecting…')
      }
      if (!controller.signal.aborted) timer = setTimeout(poll, 3000)
    }
    poll()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [ticket])
  if (state)
    return (
      <p role="status" className="warning">
        {state}
      </p>
    )
  return (
    <div className="stack items-center">
      <h3>
        {ticket.direction === 'entry' ? 'Entry' : 'Exit'} · {ticket.name}
      </h3>
      <img src={ticket.image} className="gate-code" alt="Single-use gate QR" />
      <Countdown expires={ticket.expires} />
      <div className="between">
        <a
          className="btn small"
          href={ticket.image}
          download={'ParkNear-' + ticket.parkingId + '-' + ticket.direction + '.png'}
        >
          <Download size={16} />
          Save PNG
        </a>
        <button
          className="btn small"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(ticket.code)
              setCopy('Copied')
            } catch {
              setCopy('Select and copy the code below.')
            }
          }}
        >
          <Copy size={16} />
          Copy code
        </button>
      </div>
      {copy && <small role="status">{copy}</small>}
      {copy && copy !== 'Copied' && (
        <input
          aria-label="Code to copy"
          readOnly
          value={ticket.code}
          onFocus={(e) => e.target.select()}
        />
      )}
    </div>
  )
}

export function GateDisplay() {
  const { user } = useSession()
  const sites = useData('/gates/sites', true)
  const [choice, setChoice] = useState('')
  const [ticket, setTicket] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const selected = sites.data?.find((p) => String(p.id) === (choice || String(sites.data[0]?.id)))
  async function issue(direction) {
    setBusy(true)
    setError('')
    setTicket(null)
    try {
      const QR = await import('qrcode')
      const parkingId = selected.id
      const {
        data: { data },
      } = await api.post('/gates/issue', { parkingId, direction })
      const image = await QR.default.toDataURL(data.code, {
        width: 580,
        margin: 4,
        color: { dark: '#142640' },
      })
      setTicket({ ...data, image, direction, parkingId, name: selected.name })
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="wrap page narrow">
      <Heading tag="Gate simulation" title="Gate QR">
        <Link to={'/' + user.role + '/dashboard'}>Back to dashboard</Link>
      </Heading>
      <section className="panel stack gate">
        <Link className="btn navy" to={'/' + user.role + '/gates/board'}>
          <QrCode size={18} /> QR dashboard · All gate screens
        </Link>
        <Loading query={sites} />
        {sites.data?.length === 0 ? (
          <p>No eligible parking locations available.</p>
        ) : (
          sites.data && (
            <>
              <label>
                Parking location
                <select
                  value={selected?.id || ''}
                  disabled={busy}
                  onChange={(e) => {
                    setTicket(null)
                    setChoice(e.target.value)
                    setError('')
                  }}
                >
                  {!selected && (
                    <option value="" disabled>
                      Choose a location
                    </option>
                  )}
                  {sites.data.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.area}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                Show a fresh code to each driver. Generating a code replaces the previous one for that
                location and direction.
              </p>
              <div className="gate-actions">
                {['entry', 'exit'].map((dir) => (
                  <button
                    className={'btn ' + (dir === 'entry' ? 'green' : 'navy')}
                    key={dir}
                    disabled={busy || !selected}
                    onClick={() => issue(dir)}
                  >
                    <QrCode size={18} />
                    {dir === 'entry' ? 'Entry QR' : 'Exit QR'}
                  </button>
                ))}
              </div>
              {busy && <p role="status">Creating code…</p>}
              {ticket && ticket.parkingId === selected?.id && <Ticket key={ticket.id} ticket={ticket} />}
              {selected && (
                <small>
                  {selected.available_slots} spaces available · Counts refresh every 12 seconds
                </small>
              )}
            </>
          )
        )}
        <Notice error={error} />
      </section>
    </main>
  )
}

function Visit({ visit }) {
  const v = visit
  const active = v.status === 'active'
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    setElapsed(0)
    if (!active) return
    const start = Date.now()
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000)
    return () => clearInterval(timer)
  }, [visit, active])
  const seconds = v.seconds + (active ? elapsed : 0)
  const hours = active ? Math.max(1, Math.ceil(seconds / 3600)) : v.hours
  const amount = active ? (hours * Math.round(v.hourly_rate * 100)) / 100 : v.amount
  const duration =
    seconds < 60 ? seconds + 's' : Math.floor(seconds / 60) + ' min ' + (seconds % 60) + 's'
  return (
    <div className="gate-visit">
      <div className="between">
        <h3>{v.name}</h3>
        <span className="badge yes">{active ? 'Parked' : 'Completed'}</span>
      </div>
      <p>
        {v.vehicle_number} · {v.vehicle_type}
      </p>
      <p>In · {time(v.check_in)}</p>
      {v.check_out && <p>Out · {time(v.check_out)}</p>}
      <div className="between">
        <strong>
          {duration} · ₹{amount.toFixed(2)} estimated
        </strong>
        <small>
          {hours} × ₹{v.hourly_rate}/hr
        </small>
      </div>
    </div>
  )
}

export function GateHistory() {
  const visits = useData('/gates/visits', true)
  return (
    <section className="panel stack mb-5">
      <div className="between">
        <h2>QR parking</h2>
        <ScanLink />
      </div>
      <Loading query={visits} />
      {visits.data?.length === 0 ? (
        <p>Scan an entry QR to start a simulated visit.</p>
      ) : (
        visits.data?.map((v) => <Visit key={v.id} visit={v} />)
      )}
      <small>Demo estimates use the rate at entry for each started hour. No payment is collected.</small>
    </section>
  )
}

function GateResult({ result }) {
  const entry = result.direction === 'entry'
  return (
    <>
      <div className="gate-scene" aria-hidden="true">
        <div className="gate-road" />
        <CarFront size={62} className="gate-car" />
        <div className="gate-arm" />
        <div className="gate-post" />
      </div>
      <h2 className="flex items-center gap-2" role="status">
        <CircleCheck color="#087652" />
        {entry ? 'Entry' : 'Exit'} recorded
      </h2>
      <p>
        Virtual gate opened · {result.available} spaces left at the time of {result.direction}.
      </p>
      <Visit visit={result.visit} />
      {entry && <p>Scan the exit QR at this location when you leave.</p>}
    </>
  )
}

export function GateScanner() {
  const location = useLocation()
  const navigate = useNavigate()
  const handled = useRef(null)
  const [preview, setPreview] = useState(null)
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const raw = location.hash.slice(1) || location.state?.gate
    if (!raw || handled.current === location.key) return
    handled.current = location.key
    setResult(null)
    setPreview(null)
    navigate('/scan', { replace: true, state: null })
    if (raw === 'scanner') return
    const code = gateCode(raw)
    if (code) submit('preview', { code })
    else setError('Invalid link. Scan the QR on the gate screen again.')
  }, [location.key])
  async function submit(path, values) {
    setBusy(true)
    setError('')
    try {
      const {
        data: { data },
      } = await api.post('/gates/' + path, values)
      if (path === 'preview') setPreview({ ...data, code: values.code })
      else {
        setPreview(null)
        setResult(data)
      }
    } catch (e) {
      setError(e.response ? message(e) : 'Connection lost. Check My parking before retrying.')
    } finally {
      setBusy(false)
    }
  }
  function confirm(e) {
    e.preventDefault()
    const { code, visit, rate } = preview
    submit('confirm', visit ? { code, sessionId: visit.id } : { ...asObject(e), code, rate })
  }
  return (
    <main className="wrap page narrow">
      <Heading tag="Driver · simulation" title="Parking gate">
        <Link to="/history">View my parking</Link>
      </Heading>
      <section className="panel stack gate">
        {result ? (
          <GateResult result={result} />
        ) : preview ? (
          <form className="stack" onSubmit={confirm}>
            <div className="between">
              <h2>{preview.visit ? 'Confirm exit' : 'Confirm entry'}</h2>
              <Countdown expires={preview.expires} />
            </div>
            {preview.visit ? (
              <Visit visit={preview.visit} />
            ) : (
              <>
                <h3>
                  {preview.name} · {preview.area}
                </h3>
                <p>₹{preview.rate} per started hour · Minimum one hour</p>
                <label>
                  Vehicle number
                  <input
                    name="vehicleNumber"
                    required
                    maxLength={20}
                    placeholder="MH 31 AB 1234"
                    autoComplete="off"
                  />
                </label>
                <label>
                  Vehicle type
                  <select name="vehicleType">
                    {preview.types.includes('Car') && <option>Four Wheeler</option>}
                    {preview.types.includes('Bike') && <option>Two Wheeler</option>}
                  </select>
                </label>
              </>
            )}
            <button disabled={busy} className="btn green">
              {busy ? 'Please wait…' : preview.visit ? 'Exit and open gate' : 'Enter and open gate'}
            </button>
          </form>
        ) : (
          <ScanInput busy={busy} onCode={(code) => submit('preview', { code })} />
        )}
        <Notice error={error} />
        {(preview || result) && (
          <button
            className="btn"
            disabled={busy}
            onClick={() => {
              setResult(null)
              setPreview(null)
              setError('')
            }}
          >
            Scan another QR
          </button>
        )}
        <small>Simulation only · Use a fictional plate. No physical gate or payment is connected.</small>
      </section>
    </main>
  )
}
