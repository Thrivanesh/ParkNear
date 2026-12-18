import { useState, createContext, useContext } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { ArrowRight, CarFront, MapPin, RefreshCw, ShieldCheck, Clock3, QrCode } from 'lucide-react'
import { message } from './services/api'
export const Session = createContext()
export const useSession = () => useContext(Session)
export const time = (value) =>
  value
    ? new Date(value.replace(' ', 'T') + 'Z').toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }) + ' IST'
    : '—'
export const asObject = (event) => Object.fromEntries(new FormData(event.currentTarget))
export function useAction() {
  const [state, set] = useState({})
  async function act(fn, ok) {
    set({ busy: true })
    try {
      await fn()
      set({ ok })
    } catch (e) {
      set({ error: message(e) })
    }
  }
  return { act, busy: state.busy, notice: <Notice {...state} /> }
}
export function Notice({ error, ok }) {
  return error || ok ? (
    <p role="alert" className={error ? 'error' : 'success'}>
      {error || ok}
    </p>
  ) : null
}
export function Loading({ query }) {
  return query.error ? (
    <div className="error" role="alert">
      {query.error} <button onClick={query.reload}>Retry</button>
    </div>
  ) : query.data == null ? (
    <p className="muted py-6">Loading…</p>
  ) : null
}
export function Brand() {
  return (
    <Link to="/" className="brand">
      <span>
        <CarFront size={24} strokeWidth={2.2} />
      </span>
      <b>
        Park<em>Near</em>
      </b>
    </Link>
  )
}
export function Heading({ tag, title, children }) {
  return (
    <div className="between heading">
      <div>
        <div className="eyebrow">{tag}</div>
        <h1>{title}</h1>
      </div>
      {children}
    </div>
  )
}
export function Stats({ rows }) {
  return (
    <div className="stats">
      {rows.map(([label, value, Icon = CarFront]) => (
        <div key={label}>
          <span className="tile">
            <Icon size={22} />
          </span>
          <div>
            <strong>{value ?? '—'}</strong>
            <small>{label}</small>
          </div>
        </div>
      ))}
    </div>
  )
}
export function Workspace({ links, title, query, children }) {
  const { demo, user } = useSession()
  return (
    <main className="wrap workspace">
      <aside>
        <div className="eyebrow">{title}</div>
        {links.map(([href, label, Icon]) => (
          <NavLink to={href} key={href}>
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </aside>
      <div>
        <Heading
          tag={title}
          title={links.find(([href]) => location.pathname.startsWith(href))?.[1] || title}
        >
          <div className="between">
            {demo && (
              <Link className="btn navy small" to={'/' + user.role + '/gates/board'}>
                <QrCode size={16} /> QR dashboard
              </Link>
            )}
            {demo && (
              <Link className="btn green small" to={'/' + user.role + '/gates'}>
                <QrCode size={16} /> Gate QR
              </Link>
            )}
            <button className="btn small" onClick={query.reload}>
              <RefreshCw size={15} /> Refresh
            </button>
          </div>
        </Heading>
        <Loading query={query} />
        {query.data && children}
      </div>
    </main>
  )
}
export function Photo({ p, area = false }) {
  const [broken, set] = useState('')
  const valid = p.image_url && broken !== p.image_url && p.image_type !== 'unavailable'
  return (
    <div className="photo">
      {valid ? (
        <>
          <img
            loading="lazy"
            onError={() => set(p.image_url)}
            src={p.image_url}
            alt={p.image_type === 'actual' ? p.name : 'Illustrative parking area'}
          />
          {p.image_type === 'representative' && <span className="rep">Representative photo</span>}
        </>
      ) : (
        <div className="placeholder">
          <CarFront />
          Location photo not yet available
        </div>
      )}
      {area && <span className="area-label">{p.area}</span>}
    </div>
  )
}
export function Badge({ p }) {
  return (
    <span className={'badge ' + (p.is_verified ? 'yes' : '')}>
      {p.is_verified ? <ShieldCheck size={13} /> : <Clock3 size={13} />}
      {p.demo ? 'Demo · ' : ''}
      {p.verification_status}
    </span>
  )
}
export function Trust({ p }) {
  return (
    <div className="trust">
      <span className={p.stale ? 'stale' : ''}>
        {p.stale ? 'Stale count · ' : ''}
        {p.source}
      </span>
      <br />
      {time(p.updated_at)}
    </div>
  )
}
export function status(p) {
  return p.stale
    ? ['unknown', 'Stale']
    : !p.available_slots
      ? ['full', 'Full']
      : p.available_slots / p.total_slots <= 0.25
        ? ['low', 'Few left']
        : ['open', 'Available']
}
export function ParkingCard({ p, select, selected }) {
  const [tone, label] = status(p)
  return (
    <article
      id={'spot-' + p.id}
      className={'parking-card ' + (selected ? 'selected ' : '') + (select ? 'cursor-pointer' : '')}
      onClick={() => select?.(p)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') select?.(p)
      }}
      tabIndex={select ? 0 : undefined}
    >
      <Photo p={p} area />
      <div className="card-body">
        <Badge p={p} />
        <h3>{p.name}</h3>
        <p className="address">
          <MapPin size={14} />
          {p.address}
        </p>
        {p.distance != null && <small>{p.distance.toFixed(2)} km straight-line</small>}
        <div className="numbers">
          <div>
            <b>
              {p.available_slots}/{p.total_slots}
            </b>
            Spaces
          </div>
          <div>
            <b>₹{p.price_per_hour}</b>Per hour
          </div>
          <div>
            <b>{Math.round((p.available_slots / p.total_slots) * 100) || 0}%</b>Free
          </div>
        </div>
        <Trust p={p} />
        <div className="card-bottom">
          <span className={tone}>
            <i />
            {label}
          </span>
          <Link to={'/parking/' + p.id} onClick={(e) => e.stopPropagation()}>
            View details <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </article>
  )
}
