import axios from 'axios'
import { useEffect, useState } from 'react'
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  timeout: 15000,
})
api.interceptors.response.use(
  (r) => r,
  (e) => {
    if (e.response?.status === 401 && !e.config?.url.includes('login'))
      window.dispatchEvent(new Event('expired'))
    return Promise.reject(e)
  },
)
export const message = (e) =>
  e.response?.data?.error || 'Cannot reach ParkNear. Check your connection and try again.'
export function useData(url, poll = false) {
  const [state, set] = useState({})
  const [version, refresh] = useState(0)
  useEffect(() => {
    if (!url) return
    const control = new AbortController()
    let timer
    async function load() {
      try {
        const response =
          url.startsWith('/parking?') && url.includes('sort=nearest')
            ? await api.post(
                '/parking/search',
                Object.fromEntries(new URLSearchParams(url.split('?')[1])),
                { signal: control.signal },
              )
            : await api.get(url, { signal: control.signal })
        if (!control.signal.aborted) set({ url, data: response.data.data })
      } catch (e) {
        if (!control.signal.aborted) set({ url, error: message(e) })
      }
      if (poll && !control.signal.aborted) timer = setTimeout(load, 12000)
    }
    load()
    return () => {
      control.abort()
      clearTimeout(timer)
    }
  }, [url, poll, version])
  return { ...(state.url === url ? state : {}), reload: () => refresh((n) => n + 1) }
}
export default api
