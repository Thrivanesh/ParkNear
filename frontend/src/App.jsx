import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Menu, X, Eye, EyeOff, LogOut, UserRound, FlaskConical } from 'lucide-react'
import api, { message } from './services/api'
import { Session, Brand, Notice, useSession, asObject } from './ui'
import { Home, SearchPage, Details, History, About } from './Driver'
import Admin from './Admin'
import AttendantApp from './AttendantApp'
import { GateDisplay, GateScanner } from './Gates'
import { GateBoard, GateScreen } from './GateBoard'
const landing = (user) => (user.role === 'driver' ? '/' : '/' + user.role + '/dashboard')
function Header() {
  const { user, demo, logout } = useSession()
  const [open, set] = useState(false)
  const path = useLocation().pathname
  useEffect(() => set(false), [path])
  return (
    <header>
      <div className="wrap bar">
        <Brand />
        <nav className={open ? 'visible' : ''} onClick={() => set(false)}>
          <NavLink to="/">Home</NavLink>
          <NavLink to="/search">Find parking</NavLink>
          <NavLink to="/map">Parking map</NavLink>
          {user && user.role !== 'driver' ? (
            <NavLink to={landing(user)}>Dashboard</NavLink>
          ) : (
            <NavLink to="/history">My parking</NavLink>
          )}
          <NavLink to="/about">About</NavLink>
          <div className="account">
            {user ? (
              <>
                <Link to="/profile">
                  <UserRound size={17} /> Profile
                </Link>
                <button className="btn" onClick={logout}>
                  <LogOut size={16} /> Log out
                </button>
              </>
            ) : (
              <>
                <Link to="/login">Log in</Link>
                <Link className="btn navy" to="/register">
                  Register
                </Link>
              </>
            )}
          </div>
        </nav>
        {demo && (
          <span className="demo">
            <FlaskConical size={14} /> Demo mode
          </span>
        )}
        <button className="hamb" onClick={() => set(!open)} aria-label="Menu" aria-expanded={open}>
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  )
}
function Auth({ register = false }) {
  const { state } = useLocation()
  const { user, setUser, demo } = useSession()
  const [show, setShow] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  if (user) {
    if (demo && user.role === 'driver' && state?.gate)
      return <Navigate to="/scan" replace state={{ gate: state.gate }} />
    if (demo && user.role !== 'driver' && state?.board === user.role)
      return <Navigate to={'/' + user.role + '/gates/board'} replace />
    return <Navigate to={landing(user)} replace />
  }
  async function submit(e) {
    e.preventDefault()
    const { confirm, terms, ...values } = asObject(e)
    if (register && confirm !== values.password) return setError('Passwords must match.')
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post(
        register ? '/auth/register' : '/auth/login',
        register ? { ...values, terms: !!terms } : values,
      )
      setUser(data.user, data.expiresInMs)
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="wrap page">
      <div className="auth panel">
        <div className="auth-photo">
          <h2>Find a spot just off the main road.</h2>
          <p>Explore side lanes across Nagpur.</p>
          <small>Representative photo · Raban Haaijk / Unsplash</small>
        </div>
        <form onSubmit={submit} className="stack">
          <Brand />
          <h1>{register ? 'Create a driver account' : 'Welcome back'}</h1>
          {demo && <p className="muted">Simulation only. Use test details and a unique password.</p>}
          {register && (
            <label>
              Full name
              <input name="name" autoComplete="name" required minLength="2" maxLength="80" />
            </label>
          )}
          <label>
            Email address
            <input type="email" name="email" autoComplete="email" required />
          </label>
          {register && (
            <label>
              Mobile number (optional)
              <input type="tel" name="mobile" placeholder="10 digits" />
            </label>
          )}
          <label>
            Password{' '}
            <div className="password">
              <input
                required
                name="password"
                type={show ? 'text' : 'password'}
                minLength={register ? 10 : 1}
                maxLength="72"
                autoComplete={register ? 'new-password' : 'current-password'}
                placeholder={register ? 'At least 10 characters' : ''}
              />
              <button
                type="button"
                aria-label={show ? 'Hide password' : 'Show password'}
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>
          {register && (
            <>
              <label>
                Confirm password
                <input
                  name="confirm"
                  required
                  type={show ? 'text' : 'password'}
                  autoComplete="new-password"
                />
              </label>
              <label className="check">
                <input type="checkbox" required name="terms" />
                <span>
                  I agree to the{' '}
                  <Link target="_blank" to="/about">
                    terms and privacy notice
                  </Link>
                  .
                </span>
              </label>
            </>
          )}
          <Notice error={error} />
          <button className="btn navy" disabled={busy}>
            {busy ? 'Please wait…' : register ? 'Create account' : 'Log in'}
          </button>
          <p>
            {register ? 'Already registered?' : 'New here?'}{' '}
            <Link state={state} to={register ? '/login' : '/register'}>
              {register ? 'Log in' : 'Create account'}
            </Link>
          </p>
          {!register && (
            <small>Email password reset is unavailable. Contact the operator for help.</small>
          )}
        </form>
      </div>
    </main>
  )
}
function Protected({ role, children }) {
  const { user } = useSession()
  const { pathname, hash } = useLocation()
  if (!user)
    return (
      <Navigate
        to="/login"
        replace
        state={
          pathname === '/scan'
            ? { gate: hash.slice(1) || 'scanner' }
            : pathname.endsWith('/gates/board')
              ? { board: role }
              : null
        }
      />
    )
  return role && user.role !== role ? <Navigate to={landing(user)} replace /> : children
}
function Profile() {
  const { user, logout } = useSession()
  return (
    <main className="wrap page">
      <section className="panel stack narrow">
        <div className="eyebrow">{user.role} profile</div>
        <h1>{user.name}</h1>
        <p>{user.email}</p>
        {user.mobile && <p>{user.mobile}</p>}
        <Link to={user.role === 'driver' ? '/history' : landing(user)}>
          {user.role === 'driver' ? 'My parking history' : 'Open dashboard'}
        </Link>
        <button className="btn navy" onClick={logout}>
          Log out
        </button>
      </section>
    </main>
  )
}
export default function App() {
  const [position, setPosition] = useState(null)
  const [session, set] = useState(null),
    [error, setError] = useState('')
  const path = useLocation().pathname,
    navigate = useNavigate()
  const setUser = (user, expiresInMs) => {
    setPosition(null)
    setError('')
    set((prev) => ({ ...prev, user, expiresInMs }))
  }
  useEffect(() => {
    localStorage.removeItem('parknear_attendant_token')
    const control = new AbortController()
    function expired() {
      setUser(null)
    }
    window.addEventListener('expired', expired)
    api
      .get('/auth/me', { signal: control.signal })
      .then((r) => set(r.data))
      .catch((e) => {
        if (!control.signal.aborted) setError(message(e))
      })
    return () => {
      control.abort()
      window.removeEventListener('expired', expired)
    }
  }, [])
  // Protected screens such as Profile may be idle for the entire cookie lifetime.
  useEffect(() => {
    if (!session) return
    const control = new AbortController()
    async function check() {
      try {
        const { data } = await api.get('/auth/me', { signal: control.signal })
        if (control.signal.aborted) return
        if (data.user?.id !== session.user?.id) {
          setPosition(null)
          set(data)
        }
      } catch {
        /* A temporary network failure does not prove logout. */
      }
    }
    const expiry = session.user && setTimeout(() => setUser(null), session.expiresInMs)
    window.addEventListener('focus', check)
    return () => {
      clearTimeout(expiry)
      control.abort()
      window.removeEventListener('focus', check)
    }
  }, [session])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [path])
  async function logout() {
    try {
      await api.post('/auth/logout')
      setUser(null)
      navigate('/login')
    } catch (e) {
      setError(message(e))
    }
  }
  if (!session)
    return (
      <main className="wrap page">
        <Brand />
        {error ? (
          <>
            <Notice error={error} />
            <button onClick={() => location.reload()}>Retry</button>
          </>
        ) : (
          <p>Loading…</p>
        )}
      </main>
    )
  if (session.demo && path.startsWith('/gate-screen/'))
    return (
      <Routes>
        <Route path="/gate-screen/:parkingId/:direction" element={<GateScreen key={path} />} />
        <Route path="*" element={<main>Invalid display link.</main>} />
      </Routes>
    )
  return (
    <Session.Provider value={{ ...session, setUser, logout, position, setPosition }}>
      <Header />
      {session.temporary && (
        <div className="wrap warning text-center">
          Temporary demo · Use fictional details. New accounts, visits and photos reset after sleep or
          restart.
        </div>
      )}
      <Notice error={error} />
      <Routes key={session.user?.id || 'guest'}>
        <Route path="/" element={<Home />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/map" element={<SearchPage map />} />
        <Route path="/parking/:id" element={<Details />} />
        <Route path="/about" element={<About />} />
        <Route path="/login" element={<Auth key="login" />} />
        <Route path="/register" element={<Auth key="register" register />} />
        {session.demo && (
          <>
            <Route
              path="/scan"
              element={
                <Protected role="driver">
                  <GateScanner />
                </Protected>
              }
            />
            {['admin', 'attendant'].map((role) => (
              <Route
                key={role + '-board'}
                path={'/' + role + '/gates/board'}
                element={
                  <Protected role={role}>
                    <GateBoard />
                  </Protected>
                }
              />
            ))}
            {['admin', 'attendant'].map((role) => (
              <Route
                key={role}
                path={'/' + role + '/gates'}
                element={
                  <Protected role={role}>
                    <GateDisplay />
                  </Protected>
                }
              />
            ))}
          </>
        )}
        <Route
          path="/history"
          element={
            <Protected role="driver">
              <History />
            </Protected>
          }
        />
        <Route
          path="/profile"
          element={
            <Protected>
              <Profile />
            </Protected>
          }
        />
        <Route
          path="/admin/*"
          element={
            <Protected role="admin">
              <Admin />
            </Protected>
          }
        />
        <Route
          path="/attendant/*"
          element={
            <Protected role="attendant">
              <AttendantApp />
            </Protected>
          }
        />
        <Route
          path="*"
          element={
            <main className="wrap page">
              <h1>Page unavailable</h1>
              <Link to="/">Back to ParkNear</Link>
            </main>
          }
        />
      </Routes>
      <footer>
        <div className="wrap between">
          <Brand />
          <small>
            {session.demo
              ? 'Demo locations and simulated counts · No legal approval implied'
              : 'Check local signs and restrictions before parking.'}
          </small>
          <Link to="/about">About & privacy</Link>
        </div>
      </footer>
    </Session.Provider>
  )
}
