import { useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { LayoutDashboard, CarFront, History, CheckCircle2, Users, Activity } from 'lucide-react'
import api, { useData } from './services/api'
import { Stats, Workspace, Loading, Badge, Trust, useAction, time, asObject } from './ui'
const links = [
  ['/attendant/dashboard', 'Dashboard', LayoutDashboard],
  ['/attendant/vehicles', 'Vehicles', CarFront],
  ['/attendant/history', 'Session history', History],
]
export default function AttendantApp() {
  const path = useLocation().pathname
  const [search, setSearch] = useState(''),
    [status, setStatus] = useState('all'),
    [parking, set] = useState(0)
  const history = path.endsWith('/history'),
    dashboard = path.endsWith('/dashboard')
  const query = useData('/attendant/availability', true)
  const sessions = useData(
    history
      ? '/attendant/history?' + new URLSearchParams({ status, search })
      : '/attendant/active-vehicles',
    true,
  )
  const p = query.data?.find((p) => p.id === parking) || query.data?.[0]
  const { busy, act, notice } = useAction()
  function save(fn, ok) {
    act(async () => {
      await fn()
      query.reload()
      sessions.reload()
    }, ok)
  }
  if (!links.some((l) => l[0] === path)) return <Navigate to={links[0][0]} replace />
  const enabled = p?.is_active && (p.demo || p.is_verified) && p.verification_status !== 'rejected'
  return (
    <Workspace
      links={links}
      title="Attendant"
      query={{
        ...query,
        reload: () => {
          query.reload()
          sessions.reload()
        },
      }}
    >
      <div className="stack">
        {notice}
        {p && !history ? (
          <>
            <label>
              Assigned parking
              <select value={p.id} onChange={(e) => set(+e.target.value)}>
                {query.data.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            <Stats
              rows={[
                ['Total slots', p.total_slots],
                ['Free', p.available_slots, CheckCircle2],
                ['Occupied', p.total_slots - p.available_slots, Users],
                [
                  'Occupancy',
                  Math.round((100 * (p.total_slots - p.available_slots)) / p.total_slots) + '%',
                  Activity,
                ],
              ]}
            />
            {p.demo && <p className="warning">Simulation only. Use fictional vehicle numbers.</p>}
            {!enabled && (
              <p className="warning">Operations unavailable until this site is active and eligible.</p>
            )}
            <div className="pair" key={p.id}>
              <section className="panel stack">
                <Badge p={p} />
                <h2>{p.name}</h2>
                <p>{p.address}</p>
                <progress value={p.available_slots} max={p.total_slots} />
                <Trust p={p} />
                {dashboard && (
                  <form
                    className="stack"
                    key={p.revision}
                    onSubmit={(e) => {
                      e.preventDefault()
                      const data = asObject(e)
                      save(
                        () =>
                          api.put('/attendant/availability/' + p.id, {
                            ...data,
                            availableSlots: +data.availableSlots,
                            revision: p.revision,
                          }),
                        'Count updated and logged.',
                      )
                    }}
                  >
                    <label>
                      Available slots
                      <input
                        required
                        name="availableSlots"
                        type="number"
                        min="0"
                        max={p.total_slots}
                        defaultValue={p.available_slots}
                      />
                    </label>
                    <label>
                      Reason
                      <input required minLength="4" name="reason" placeholder="Physical count" />
                    </label>
                    <button className="btn navy" disabled={busy || !enabled}>
                      Save correction
                    </button>
                  </form>
                )}
              </section>
              <form
                className="panel stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  const data = asObject(e),
                    form = e.currentTarget
                  save(async () => {
                    await api.post('/attendant/vehicle-entry', { ...data, parkingId: p.id })
                    form.reset()
                  }, 'Vehicle entry recorded.')
                }}
              >
                <div className="eyebrow">Vehicle entry</div>
                <h2>Record arrival</h2>
                <label>
                  Registration number
                  <input name="vehicleNumber" placeholder="MH 31 AB 1234" required />
                </label>
                <label>
                  Vehicle type
                  <select name="vehicleType">
                    {p.vehicle_type.includes('Car') && <option>Four Wheeler</option>}
                    {p.vehicle_type.includes('Bike') && <option>Two Wheeler</option>}
                  </select>
                </label>
                <button disabled={busy || !enabled || !p.available_slots} className="btn green">
                  {p.available_slots ? 'Record vehicle entry' : 'Parking full'}
                </button>
              </form>
            </div>
          </>
        ) : (
          !history && <p>No locations assigned.</p>
        )}
        <section className="panel stack">
          <h2>{history ? 'Recent sessions' : 'Active vehicles'}</h2>
          {history && (
            <div className="pair">
              <input
                placeholder="Search registration"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option>all</option>
                <option>active</option>
                <option>completed</option>
              </select>
            </div>
          )}
          <Loading query={sessions} />
          {sessions.data?.length === 0 && <p>No matching vehicles.</p>}
          {sessions.data?.map((row) => (
            <div className="row" key={row.id}>
              <div>
                <b>{row.vehicle_number}</b>
                <p>
                  {row.parking_name} · {row.vehicle_type}
                </p>
              </div>
              <div>
                <small>In · {time(row.check_in)}</small>
                <br />
                <small>{row.check_out ? 'Out · ' + time(row.check_out) : row.status}</small>
              </div>
              {row.status === 'active' && (
                <button
                  disabled={busy}
                  className="btn"
                  onClick={() => {
                    if (window.confirm('Record exit for ' + row.vehicle_number + '?'))
                      save(() => api.post('/attendant/vehicle-exit/' + row.id), 'Exit recorded.')
                  }}
                >
                  Exit vehicle
                </button>
              )}
            </div>
          ))}
        </section>
      </div>
    </Workspace>
  )
}
