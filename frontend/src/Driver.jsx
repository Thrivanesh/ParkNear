import { useState, useEffect } from 'react'
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom'
import {
  ArrowRight,
  ArrowLeft,
  MapPin,
  LocateFixed,
  Search,
  Map as MapIcon,
  List,
  Navigation,
  ShieldCheck,
  Timer,
  CarFront,
  Flag,
  ParkingSquare,
  Layers,
  SlidersHorizontal,
} from 'lucide-react'
import ParkingMap from './ParkingMap'
import { ScanLink, GateHistory } from './Gates'
import {
  Badge,
  Trust,
  Heading,
  Stats,
  Notice,
  Loading,
  ParkingCard,
  Photo,
  useSession,
  useAction,
  time,
} from './ui'
import api, { useData } from './services/api'

function useLocate(success) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  function locate() {
    if (!navigator.geolocation) return setError('Location access is unavailable. Search by area.')
    setBusy(true)
    setError('')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setBusy(false)
        success([coords.latitude, coords.longitude])
      },
      () => {
        setBusy(false)
        setError('Location unavailable. Check browser permissions or search by area.')
      },
      { timeout: 12000 },
    )
  }
  return { locate, busy, error }
}
function HeroArt() {
  return (
    <div className="hero-art" aria-hidden="true">
      <svg viewBox="0 0 500 280" preserveAspectRatio="xMidYMid slice">
        <image href="/photos/7.webp" width="500" height="625" y="-120" />
        <rect width="500" height="280" fill="#061b33" opacity=".25" />
        <path
          d="M148 190 L148 206 Q148 215 158 215 H350 Q358 215 358 205 V100"
          stroke="#10233f"
          strokeWidth="5"
          opacity=".45"
          fill="none"
        />
        <path
          d="M148 190 L148 206 Q148 215 158 215 H350 Q358 215 358 205 V100"
          stroke="#60efb5"
          strokeWidth="3"
          strokeDasharray="6 5"
          fill="none"
        />
        <circle cx="148" cy="188" r="21" fill="#77ffd9" opacity=".35" />
        <circle cx="148" cy="188" r="12" stroke="white" strokeWidth="2" fill="#1bab7d" />
        <path d="M142 189L154 182L150 195L148 189Z" fill="white" />
        <g transform="translate(358,105)">
          <ellipse rx="17" ry="6" fill="#041728" opacity=".6" />
          <path
            d="M0 0 C-7 -10 -26 -27 -26 -42 A26 26 0 1 1 26 -42 C26 -27 7 -10 0 0Z"
            fill="#18b880"
            stroke="white"
            strokeWidth="3"
          />
          <text y="-32" textAnchor="middle" fontSize="30" fontWeight="800" fill="white">
            P
          </text>
        </g>
      </svg>
    </div>
  )
}
export function Home() {
  const stats = useData('/stats', true),
    spots = useData('/parking?includeDemo=true', true),
    areas = useData('/areas')
  const [term, set] = useState('')
  const navigate = useNavigate(),
    { demo, setPosition, user } = useSession()
  const geo = useLocate((position) => {
    setPosition(position)
    navigate('/search')
  })
  return (
    <main>
      <section className="hero">
        <HeroArt />
        <div className="wrap">
          <div className="hero-content">
            <div className="city">
              <MapPin size={15} /> Nagpur, Maharashtra
            </div>
            <h1>
              Find parking <br />
              <span>off the main road.</span>
            </h1>
            <p>
              Explore nearby side lanes, compare hourly rates and check the latest recorded availability.
            </p>
            <form
              className="searchbar"
              onSubmit={(e) => {
                e.preventDefault()
                navigate('/search?search=' + encodeURIComponent(term))
              }}
            >
              <Search size={21} />
              <input
                value={term}
                onChange={(e) => set(e.target.value)}
                aria-label="Search parking"
                placeholder="Search an area or landmark"
              />
              <button className="btn green">
                Find parking <ArrowRight size={17} />
              </button>
            </form>
            <div className="quick">
              <button onClick={geo.locate} disabled={geo.busy}>
                <LocateFixed size={16} />
                {geo.busy ? 'Locating…' : 'Use current location'}
              </button>
              {demo && user?.role === 'driver' && <ScanLink compact />}
              {areas.data?.slice(0, 3).map((a) => (
                <Link key={a} to={'/search?area=' + encodeURIComponent(a)}>
                  {a}
                </Link>
              ))}
            </div>
            <Notice error={geo.error} />
          </div>
        </div>
      </section>
      <div className="wrap home">
        <Stats
          rows={[
            [demo ? 'Demo locations' : 'Parking locations', stats.data?.totalLocations, ParkingSquare],
            ['Recorded free spaces', stats.data?.availableSpaces, CarFront],
            ['Areas covered', areas.data?.length, Layers],
            ['Verified locations', stats.data?.verifiedLocations, ShieldCheck],
          ]}
        />
        <div className="between section-title">
          <div>
            <h2>Nearby parking</h2>
            <p>
              {demo
                ? 'Simulated counts · Locations pending approval'
                : 'Recorded counts can change before arrival'}
            </p>
          </div>
          <Link to="/search">
            View all <ArrowRight size={16} />
          </Link>
        </div>
        <Loading query={spots} />
        <div className="cards">
          {spots.data?.slice(0, 6).map((p) => (
            <ParkingCard key={p.id} p={p} />
          ))}
        </div>
        {spots.data?.length === 0 && <p>No locations are published yet.</p>}
        <section className="guide">
          <h2>How ParkNear works</h2>
          <div>
            {[
              [
                Search,
                'Search by area',
                'Enter a neighbourhood or use your position to see nearby spaces.',
              ],
              [
                MapIcon,
                'Compare locations',
                'Check the fee, supported vehicles and when staff last counted spaces.',
              ],
              [
                Navigation,
                'Park and confirm',
                'Follow local signs. Once parked, save your arrival to your history.',
              ],
            ].map(([Icon, t, s], i) => (
              <div key={t}>
                <Icon />
                <h3>
                  {i + 1}. {t}
                </h3>
                <p>{s}</p>
              </div>
            ))}
          </div>
        </section>
        <section className="benefits">
          <h2>Why side lanes?</h2>
          <p>
            Discover alternatives to main-road parking, check costs before you go and flag inaccurate
            counts for staff review. Attendants can update spaces without installing roadside sensors.
          </p>
          <Link to="/about">
            About ParkNear <ArrowRight size={16} />
          </Link>
        </section>
      </div>
    </main>
  )
}
function TimerControl() {
  const { user } = useSession()
  const history = useData(user?.role === 'driver' ? '/driver/history' : null)
  const { act, busy, notice } = useAction()
  if (!history.data) return null
  const active = history.data.timer
  return (
    <div>
      {notice}
      <button
        disabled={busy}
        className="btn small"
        onClick={() =>
          act(async () => {
            await api.post('/driver/timer', { action: active ? 'cancel' : 'start' })
            history.reload()
          })
        }
      >
        <Timer size={16} />
        {active ? 'Cancel search timer' : 'Start search timer'}
      </button>
      {active && <small className="timer-start">Started {time(active.started_at)}</small>}
    </div>
  )
}
export function SearchPage({ map = false }) {
  const location = useLocation(),
    navigate = useNavigate(),
    areas = useData('/areas')
  const [filters, setFilters] = useState(() => Object.fromEntries(new URLSearchParams(location.search)))
  const { position, setPosition } = useSession()
  const [selected, select] = useState(null)
  const [expanded, setExpanded] = useState(false)
  const [term, setTerm] = useState(filters.search || '')
  const change = (k, v) => {
    select(null)
    setFilters((f) => ({ ...f, [k]: v }))
  }
  const geo = useLocate((coords) => {
    setPosition(coords)
    change('sort', 'nearest')
  })
  useEffect(() => {
    if (term === (filters.search || '')) return
    const t = setTimeout(() => change('search', term), 240)
    return () => clearTimeout(t)
  }, [term, filters.search])
  const sort =
    filters.sort === 'nearest' && !position
      ? 'availability'
      : filters.sort || (position ? 'nearest' : 'availability')
  const params = new URLSearchParams({ ...filters, sort, includeDemo: true })
  params.delete('lat')
  params.delete('lng')
  if (sort === 'nearest' && position) {
    params.set('lat', position[0])
    params.set('lng', position[1])
  }
  const spots = useData('/parking?' + params, true)
  function clear() {
    setTerm('')
    setFilters({})
    setPosition(null)
    select(null)
  }
  const toggle = (target) => navigate(target + '?' + new URLSearchParams({ ...filters, search: term }))
  function show(p) {
    select(p.id)
    const card = document.getElementById('spot-' + p.id)
    if (window.matchMedia('(max-width: 850px)').matches) {
      document.querySelector('.mapbox')?.scrollIntoView({ block: 'start' })
    } else if (card) {
      const results = card.parentElement
      results.scrollTop += card.getBoundingClientRect().top - results.getBoundingClientRect().top - 4
    }
  }
  return (
    <main className="wrap page">
      <Heading tag="Nagpur" title="Find parking">
        <div className="switch">
          <button className={!map ? 'on' : ''} onClick={() => toggle('/search')}>
            <List size={16} /> List
          </button>
          <button className={map ? 'on' : ''} onClick={() => toggle('/map')}>
            <MapIcon size={16} /> Map
          </button>
        </div>
      </Heading>
      <div className="panel filters stack">
        <div>
          <input
            aria-label="Parking name"
            placeholder="Search parking or landmark"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
          <select
            aria-label="Area"
            value={filters.area || ''}
            onChange={(e) => change('area', e.target.value)}
          >
            <option value="">All Nagpur</option>
            {areas.data?.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
          <select
            aria-label="Availability"
            value={filters.availability || 'all'}
            onChange={(e) => change('availability', e.target.value)}
          >
            <option value="all">All availability</option>
            <option value="available">Spaces available</option>
            <option value="full">Full only</option>
          </select>
          <button className="btn" onClick={geo.locate} disabled={geo.busy}>
            <LocateFixed size={17} />
            {geo.busy ? 'Locating…' : 'My location'}
          </button>
          <button
            className="btn extra-toggle"
            aria-expanded={expanded}
            aria-controls="more-filters"
            onClick={() => setExpanded(!expanded)}
          >
            <SlidersHorizontal size={16} /> {expanded ? 'Fewer filters' : 'More filters'}
          </button>
        </div>
        <div id="more-filters" className={'more-filters ' + (expanded ? '' : 'closed')}>
          <select
            aria-label="Vehicle type"
            value={filters.vehicleType || ''}
            onChange={(e) => change('vehicleType', e.target.value)}
          >
            <option value="">Any vehicle</option>
            <option>Two Wheeler</option>
            <option>Four Wheeler</option>
          </select>
          {['minPrice', 'maxPrice'].map((k) => (
            <input
              type="number"
              min="0"
              step="0.01"
              aria-label={k === 'minPrice' ? 'Minimum hourly price' : 'Maximum hourly price'}
              key={k}
              value={filters[k] || ''}
              placeholder={k === 'minPrice' ? 'Min ₹/hr' : 'Max ₹/hr'}
              onChange={(e) => change(k, e.target.value)}
            />
          ))}
          <select
            aria-label="Sort"
            value={sort}
            onChange={(e) =>
              e.target.value === 'nearest' && !position ? geo.locate() : change('sort', e.target.value)
            }
          >
            <option value="availability">Most available</option>
            <option value="nearest">Nearest first</option>
            <option value="price">Lowest price</option>
          </select>
          <label className="check">
            <input
              type="checkbox"
              checked={filters.verified === 'true'}
              onChange={(e) => change('verified', String(e.target.checked))}
            />
            Verified only
          </label>
          <button onClick={clear}>Clear filters</button>
        </div>
      </div>
      <Notice error={geo.error} />
      <div className="between my-5">
        <strong>{spots.data?.length ?? '…'} locations</strong>
        <TimerControl />
      </div>
      <div className={map ? 'split' : ''}>
        <div className={map ? 'results' : 'cards'}>
          <Loading query={spots} />
          {spots.data?.map((p) => (
            <ParkingCard
              key={p.id}
              p={p}
              selected={map && selected === p.id}
              select={
                map
                  ? (spot) => {
                      select(spot.id)
                      if (innerWidth <= 850)
                        document.querySelector('.mapbox')?.scrollIntoView({ block: 'start' })
                    }
                  : null
              }
            />
          ))}
          {spots.data?.length === 0 && (
            <div className="panel stack">
              <h3>No matches</h3>
              <p>Try another area or price, or clear the filters.</p>
              <button className="btn" onClick={clear}>
                Clear filters
              </button>
            </div>
          )}
        </div>
        {map && (
          <ParkingMap
            spots={spots.data || []}
            selected={selected}
            select={show}
            clearSelection={(id) => select((current) => (current === id ? null : current))}
            position={position}
          />
        )}
      </div>
    </main>
  )
}
export function Details() {
  const { id } = useParams(),
    spot = useData('/parking/' + id, true)
  const p = spot.data,
    { user, reportReasons } = useSession(),
    { act, busy, notice } = useAction()
  const [reported, set] = useState(false),
    [arrived, confirm] = useState(false)
  return (
    <main className="wrap page">
      <Link to="/search">
        <ArrowLeft size={16} /> Back to search
      </Link>
      <Loading query={spot} />
      {p && (
        <div className="details">
          <section className="panel stack">
            <Badge p={p} />
            <h1>{p.name}</h1>
            <p>
              {p.address} · {p.area}, Nagpur
            </p>
            <Photo p={p} />
            {p.image_attribution && (
              <small>
                {p.image_source_url ? (
                  <a target="_blank" rel="noreferrer" href={p.image_source_url}>
                    {p.image_attribution}
                  </a>
                ) : (
                  p.image_attribution
                )}{' '}
                · {p.image_license}{' '}
                {p.photo_verified_at && '· Photo checked ' + time(p.photo_verified_at)}
              </small>
            )}
            <ParkingMap spots={[p]} />
          </section>
          <aside className="panel stack">
            <h2>Plan your arrival</h2>
            <div className="numbers">
              <div>
                <b>
                  {p.available_slots}/{p.total_slots}
                </b>
                Free spaces
              </div>
              <div>
                <b>₹{p.price_per_hour}</b>Per hour
              </div>
              <div>
                <b>{p.vehicle_type}</b>Vehicle
              </div>
            </div>
            <Trust p={p} />
            <strong>Confidence · {p.confidence}</strong>
            {p.stale && <p className="warning">This count may be out of date. Check on arrival.</p>}
            <p>
              <b>Hours</b> · {p.hours || 'Unconfirmed'}
            </p>
            <p>
              <b>Rules</b> · {p.rules || 'Check local restrictions and posted signs.'}
            </p>
            <div className="warning">
              {p.demo
                ? 'Simulation only. The example pin may differ from the named area. Do not use it to park. '
                : ''}
              Counts can change. No space is guaranteed or reserved.
            </div>
            <a
              className="btn green"
              target="_blank"
              rel="noreferrer"
              href={`https://www.openstreetmap.org/directions?from=&to=${p.latitude}%2C${p.longitude}`}
            >
              <Navigation size={17} />
              Get directions{p.demo ? ' · demo pin' : ''}
            </a>
            {user?.role === 'driver' ? (
              <>
                {p.demo && <ScanLink />}
                <button
                  className="btn navy"
                  disabled={busy || arrived}
                  onClick={() =>
                    act(async () => {
                      await api.post('/driver/' + id + '/arrival')
                      confirm(true)
                    }, 'Saved to My parking. No reservation was made.')
                  }
                >
                  {arrived ? 'Arrival recorded' : p.demo ? 'Simulate arrival' : 'Confirm arrival'}
                </button>
                <button className="btn" onClick={() => set(!reported)}>
                  <Flag size={16} /> Report incorrect availability
                </button>
                {reported && (
                  <form
                    className="stack"
                    onSubmit={(e) => {
                      e.preventDefault()
                      const reason = e.currentTarget.reason.value
                      act(async () => {
                        await api.post('/driver/' + id + '/report', { reason })
                        set(false)
                      }, 'Sent to staff for review.')
                    }}
                  >
                    <select name="reason">
                      {reportReasons.map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                    <button disabled={busy} className="btn navy">
                      Send report
                    </button>
                  </form>
                )}
                {notice}
              </>
            ) : !user ? (
              <Link to="/login">Log in to confirm arrival or report a problem</Link>
            ) : (
              <small>Driver sign-in required for arrivals and reports.</small>
            )}
          </aside>
        </div>
      )}
    </main>
  )
}
export function History() {
  const { demo } = useSession()
  const query = useData('/driver/history'),
    data = query.data
  return (
    <main className="wrap page">
      <Heading tag="Driver" title="My parking">
        <Link className="btn navy" to="/search">
          Find parking
        </Link>
      </Heading>
      {demo && <GateHistory />}
      <Loading query={query} />
      <section className="panel stack">
        <h2>Arrival history</h2>
        {data?.arrivals.length === 0 && <p>Confirm an arrival on a parking page to see it here.</p>}
        {data?.arrivals.map((row) => (
          <div key={row.id} className="row">
            <b>{row.name}</b>
            <span>{time(row.arrived_at)}</span>
            <small>
              {row.started_at
                ? 'Search took ' +
                  Math.round(
                    (Date.parse(row.arrived_at.replace(' ', 'T') + 'Z') -
                      Date.parse(row.started_at.replace(' ', 'T') + 'Z')) /
                      1000,
                  ) +
                  ' seconds'
                : 'Untimed'}
            </small>
          </div>
        ))}
      </section>
    </main>
  )
}
export function About() {
  return (
    <main className="wrap page">
      <section className="narrow panel stack">
        <div className="eyebrow">About ParkNear</div>
        <h1>Side-lane parking in Nagpur</h1>
        <p>
          ParkNear helps drivers compare parking near Sitabuldi, Dharampeth, Sadar and other commercial
          areas. Attendants count vehicles and administrators review site permissions. Community reports
          go to staff for review.
        </p>
        <h2>Terms of use</h2>
        <p>
          Observe signs and local rules. Listings do not reserve a space. Demo sites, counts and arrivals
          are simulated. Representative photos illustrate parking and do not establish location or
          authorization.
        </p>
        <h2>Privacy</h2>
        <p>
          ParkNear stores account details, voluntary search times, arrivals and reports. Staff record
          vehicle numbers for entry and exit. A demo QR visit links your account to the fictional plate,
          parking times and rate. QR images are decoded on your device. Your position is used on request
          to calculate distance and is not saved in the parking database. Map tiles and directions use
          OpenStreetMap. Contact the operator for access or deletion requests. Use fictional details in
          demo mode.
        </p>
        <small>
          Hero photo by <a href="https://unsplash.com/photos/WPVtT0MEM00">Ivana Cajina</a> · Sign-in
          photo by <a href="https://unsplash.com/photos/wftNpcjCHT4">Raban Haaijk</a> ·{' '}
          <a href="https://unsplash.com/license">Unsplash License</a>
        </small>
      </section>
    </main>
  )
}
