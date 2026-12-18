import { useState, useEffect } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Users,
  Flag,
  MapPin,
  ShieldCheck,
  ChartColumn,
  Plus,
  Download,
  Clock3,
  ParkingSquare,
  CarFront,
  Activity,
  Timer,
  CheckCircle2,
  RefreshCw,
  Navigation,
} from 'lucide-react'
import {
  Workspace,
  useSession,
  useAction,
  Loading,
  Stats,
  Photo,
  Badge,
  Trust,
  time,
  asObject,
} from './ui'
import api, { useData } from './services/api'
import ParkingMap from './ParkingMap'
const links = [
  ['dashboard', 'Dashboard', LayoutDashboard],
  ['parking', 'Parking', MapPin],
  ['attendants', 'Attendants', ShieldCheck],
  ['users', 'Users', Users],
  ['reports', 'Reports', Flag],
  ['analytics', 'Analytics', ChartColumn],
].map(([p, ...rest]) => ['/admin/' + p, ...rest])
function Upload({ p, reload }) {
  const { demo } = useSession(),
    { busy, act, notice } = useAction()
  const [preview, set] = useState('')
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview],
  )
  return (
    <form
      className="panel stack"
      onSubmit={(e) => {
        e.preventDefault()
        const body = new FormData(e.currentTarget)
        body.set('revision', p.revision)
        act(async () => {
          await api.post('/admin/parking/' + p.id + '/photo', body)
          reload()
        }, 'Photo saved')
      }}
    >
      <h2>Location photo</h2>
      <p>Save location changes first. Uploading a photo reloads this page.</p>
      {preview ? <img className="preview" src={preview} alt="Upload preview" /> : <Photo p={p} />}
      <label>
        JPEG, PNG or WebP · up to 5 MB
        <input
          name="photo"
          type="file"
          required
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const file = e.target.files[0]
            e.target.setCustomValidity(file?.size > 5242880 ? 'Maximum file size is 5 MB' : '')
            set(file && file.size <= 5242880 ? URL.createObjectURL(file) : '')
          }}
        />
      </label>
      <label>
        Photo type
        <select name="image_type">
          <option value="representative">Representative</option>
          {!demo && <option value="actual">Actual location</option>}
        </select>
      </label>
      <label>
        Source URL (optional)
        <input type="url" placeholder="https://" name="image_source_url" />
      </label>
      <label>
        Photographer or attribution
        <input required name="image_attribution" />
      </label>
      <label>
        Licence or permission
        <input required name="image_license" />
      </label>
      <label className="check">
        <input type="checkbox" name="confirmed" required value="yes" />I have permission to publish this
        photo and have checked the site match for any actual photo.
      </label>
      {notice}
      <button disabled={busy} className="btn navy">
        Upload photo
      </button>
    </form>
  )
}
function Editor({ p = {}, staff, reload }) {
  const navigate = useNavigate(),
    { demo } = useSession(),
    { busy, act, notice } = useAction()
  const [point, pick] = useState([p.latitude ?? 21.1458, p.longitude ?? 79.0882])
  function save(e) {
    e.preventDefault()
    const values = asObject(e)
    for (const key of [
      'price_per_hour',
      'total_slots',
      'available_slots',
      'is_active',
      'side_lane',
      'latitude',
      'longitude',
    ])
      values[key] = Number(values[key])
    values.attendant_id = +values.attendant_id || null
    act(async () => {
      if (p.id) {
        await api.put('/admin/parking/' + p.id, { ...values, revision: p.revision })
        reload()
      } else {
        const r = await api.post('/admin/parking', values)
        navigate('/admin/parking/edit/' + r.data.data.id)
      }
    }, 'Saved.')
  }
  function field(name, label, type = 'text', required = true) {
    return (
      <label key={name}>
        {label}
        <input
          name={name}
          type={type}
          required={required}
          min={type === 'number' ? (name === 'total_slots' ? 1 : 0) : undefined}
          step={name === 'price_per_hour' ? '.01' : undefined}
          defaultValue={p[name] ?? ''}
        />
      </label>
    )
  }
  return (
    <div className="edit">
      <form className="panel stack" onSubmit={save}>
        <h2>{p.id ? 'Edit location' : 'Add location'}</h2>
        {field('name', 'Parking name')}
        {field('area', 'Area')}
        {field('address', 'Address')}
        <p>Click the map to select coordinates.</p>
        <ParkingMap point={point.map(Number)} pick={pick} />
        <div className="pair">
          {['latitude', 'longitude'].map((key, i) => (
            <label key={key}>
              {i ? 'Longitude' : 'Latitude'}
              <input
                name={key}
                type="number"
                step="any"
                required
                value={point[i]}
                onChange={(e) => pick(point.map((v, j) => (i === j ? e.target.value : v)))}
              />
            </label>
          ))}
        </div>
        <div className="pair">
          {field('total_slots', 'Capacity', 'number')}
          {field('available_slots', 'Available slots', 'number')}
        </div>
        {field('reason', 'Reason for count or capacity change', 'text', false)}
        {field('price_per_hour', 'Price per hour (₹)', 'number')}
        <label>
          Vehicles
          <select name="vehicle_type" defaultValue={p.vehicle_type}>
            <option>Car & Bike</option>
            <option>Car</option>
            <option>Bike</option>
          </select>
        </label>
        {field('hours', 'Confirmed hours', 'text', false)}
        {field('rules', 'Parking rules', 'text', false)}
        <label>
          Site type
          <select name="side_lane" defaultValue={p.side_lane}>
            <option value="1">Side lane</option>
            <option value="0">Other</option>
          </select>
        </label>
        <label>
          Visibility
          <select name="is_active" defaultValue={p.is_active}>
            <option value="1">Active</option>
            <option value="0">Inactive</option>
          </select>
        </label>
        <label>
          Assigned attendant
          <select name="attendant_id" defaultValue={p.attendant_id || ''}>
            <option value="">Unassigned</option>
            {staff.map((s) => (
              <option value={s.id} key={s.id}>
                {s.name} · #{s.id}
              </option>
            ))}
          </select>
        </label>
        <h3>Authorization review</h3>
        <p>
          {demo
            ? 'Demo listings cannot be approved as real sites.'
            : 'Inspect original documents before approval. Record the authority and permit reference.'}
        </p>
        <label>
          Status
          <select name="verification_status" defaultValue={p.verification_status}>
            <option>pending</option>
            <option disabled={demo}>verified</option>
            <option>rejected</option>
          </select>
        </label>
        <label>
          Evidence or review notes
          <textarea name="evidence" maxLength="1000" />
        </label>
        {notice}
        <button disabled={busy} className="btn green">
          {p.id ? 'Save changes' : 'Create location'}
        </button>
        <Link to="/admin/parking">Back to locations</Link>
      </form>
      <aside className="stack">
        {p.id ? (
          <>
            <Upload p={p} reload={reload} />
            <section className="panel stack">
              <h3>Review history</h3>
              {p.reviews.map((r, i) => (
                <div key={i}>
                  <b>{r.status}</b> · {r.evidence}
                  <p>{time(r.created_at)}</p>
                </div>
              ))}
              <h3>Availability log</h3>
              {p.logs.map((r, i) => (
                <div key={i}>
                  {r.reason} · {r.previous_available_slots} → {r.new_available_slots}
                  <p>{time(r.created_at)}</p>
                </div>
              ))}
            </section>
          </>
        ) : (
          <p className="panel">Save this location to add its photo.</p>
        )}
      </aside>
    </div>
  )
}
function Analytics({ data, reload, full }) {
  const { demo } = useSession(),
    { busy, act, notice } = useAction()
  const t = data.totals
  return (
    <div className="stack">
      <p className="warning">
        {demo
          ? 'Simulation only. These figures do not measure real-world impact.'
          : 'Counts reflect recorded availability. Stale counts may differ from conditions on site.'}
      </p>
      <Stats
        rows={Object.entries({
          Locations: t.locations,
          Verified: t.verified,
          Pending: t.pending,
          Available: t.available,
          Occupied: t.occupied,
          'Active sessions': t.active,
          Completed: t.completed,
          'Pending reports': t.pendingReports,
          Reports: t.reports,
          Arrivals: t.arrivals,
          'Avg. search (s)': t.averageSeconds,
          'Updates in 24h': t.updates24h,
        }).map(([k, v], i) => [
          k,
          v,
          [
            MapPin,
            ShieldCheck,
            Clock3,
            ParkingSquare,
            CarFront,
            Activity,
            CheckCircle2,
            Flag,
            Flag,
            Navigation,
            Timer,
            RefreshCw,
          ][i],
        ])}
      />
      <section className="panel stack">
        <div className="between">
          <h2>Occupancy by area</h2>
          <a className="btn" href="/api/admin/analytics.csv">
            <Download size={16} /> Export CSV
          </a>
        </div>
        {data.areas.map((r) => (
          <div key={r.area}>
            <div className="between">
              <b>
                {r.area} · {r.occupancy}% occupied
              </b>
              <small>
                {r.available} free · {r.occupied} occupied · Side lanes{' '}
                {r.laneUtilization == null ? '—' : r.laneUtilization + '%'}
              </small>
            </div>
            <progress value={r.occupancy} max={100} />
          </div>
        ))}
      </section>
      {!full ? (
        <Link to="/admin/analytics">View analytics and field studies →</Link>
      ) : (
        <>
          <div className="pair">
            {Object.entries({
              days: 'Daily sessions',
              hours: 'Peak entry hours · IST',
              updates: 'Daily count updates',
              reports: 'Community reports',
            }).map(([key, label]) => (
              <section className="panel stack" key={key}>
                <h3>{label}</h3>
                {!data[key].length && <p>No records yet.</p>}
                {data[key].map((r, i) => (
                  <div key={i} className="between">
                    <span>{Object.values(r)[0]}</span>
                    <b>{Object.values(r)[1]}</b>
                  </div>
                ))}
              </section>
            ))}
          </div>
          <form
            className="panel stack"
            onSubmit={(e) => {
              e.preventDefault()
              const v = asObject(e),
                form = e.currentTarget
              act(async () => {
                await api.post('/admin/studies', {
                  ...v,
                  main_road_count: +v.main_road_count,
                  search_minutes: +v.search_minutes,
                  utilization: +v.utilization,
                })
                form.reset()
                reload()
              }, 'Observation recorded')
            }}
          >
            <h2>{demo ? 'Simulated field study' : 'Field observations'}</h2>
            <div className="pair">
              <label>
                Area
                <input required name="area" />
              </label>
              <label>
                Date
                <input type="date" name="observed_on" required />
              </label>
              <label>
                Phase
                <select name="phase">
                  <option>before</option>
                  <option>after</option>
                </select>
              </label>
              {[
                'Main-road parked vehicles',
                'Average search (minutes)',
                'Side-lane utilization (%)',
              ].map((label, i) => (
                <label key={label}>
                  {label}
                  <input
                    type="number"
                    min="0"
                    step={i ? 'any' : '1'}
                    required
                    name={['main_road_count', 'search_minutes', 'utilization'][i]}
                  />
                </label>
              ))}
            </div>
            <label>
              Method and source
              <input name="notes" required minLength="4" />
            </label>
            {notice}
            <button className="btn navy" disabled={busy}>
              Save observation
            </button>
          </form>
          {data.studies.map((r, i) => (
            <div className="panel" key={i}>
              <b>
                {r.area} · {r.phase} · {r.observed_on}
              </b>
              <p>
                {r.main_road_count} main-road vehicles · {r.search_minutes} min · {r.utilization}%
                side-lane use
              </p>
              <p>{r.notes}</p>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
export default function Admin() {
  const path = useLocation().pathname
  const [, , section, mode, id] = path.split('/')
  const editing = section === 'parking' && ['new', 'edit'].includes(mode)
  const query = useData(
    '/admin/' +
      (section === 'dashboard'
        ? 'analytics'
        : editing && id
          ? 'parking/' + id
          : editing
            ? 'attendants'
            : section),
    ['dashboard', 'analytics', 'reports'].includes(section),
  )
  const staff = useData(editing ? '/admin/attendants' : null)
  const { act, busy, notice } = useAction()
  const data = query.data
  if (!links.some(([href]) => href === '/admin/' + section))
    return <Navigate to="/admin/dashboard" replace />
  return (
    <Workspace links={links} query={query} title="Administration">
      {editing ? (
        <>
          <Loading query={staff} />
          {staff.data && data && (
            <Editor
              key={path + data.revision}
              p={id ? data : undefined}
              staff={staff.data}
              reload={query.reload}
            />
          )}
        </>
      ) : ['analytics', 'dashboard'].includes(section) ? (
        <Analytics data={data} full={section === 'analytics'} reload={query.reload} />
      ) : (
        <div className="panel stack">
          {section === 'parking' && (
            <Link to="/admin/parking/new" className="btn navy self-start">
              <Plus size={16} /> Add location
            </Link>
          )}
          {section === 'attendants' && (
            <p>Create accounts using the secure operator script. Assign locations in Parking.</p>
          )}
          {notice}
          {!data?.length && <p>No records yet.</p>}
          {data?.map((r) => (
            <div className="row" key={r.id}>
              {section === 'parking' ? (
                <>
                  <Photo p={r} />
                  <div>
                    <b>{r.name}</b>
                    <p>
                      {r.area} · {r.available_slots}/{r.total_slots} free ·{' '}
                      {r.is_active ? 'Active' : 'Inactive'}
                    </p>
                    <Trust p={r} />
                  </div>
                  <Badge p={r} />
                  <Link to={'/admin/parking/edit/' + r.id}>Edit & review</Link>
                </>
              ) : section === 'reports' ? (
                <>
                  <div>
                    <b>{r.name}</b>
                    <p>
                      {r.reason} · {time(r.created_at)}
                    </p>
                  </div>
                  {r.reviewed_at ? (
                    <small>Reviewed {time(r.reviewed_at)}</small>
                  ) : (
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() =>
                        act(async () => {
                          await api.post('/admin/reports/' + r.id + '/review')
                          query.reload()
                        }, 'Reviewed. Counts unchanged.')
                      }
                    >
                      Mark reviewed
                    </button>
                  )}
                </>
              ) : (
                <>
                  <b>
                    #{r.id} · {r.name}
                  </b>
                  {section === 'users' ? (
                    <span>
                      {r.role} · {r.enabled ? 'Active' : 'Disabled'} · {time(r.created_at)}
                    </span>
                  ) : (
                    <span>{r.locations || 'Unassigned'}</span>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </Workspace>
  )
}
