import { useEffect, useRef, useState } from 'react'
import { Camera, ImageUp } from 'lucide-react'
import { Notice } from './ui'

// A phone camera opens the same-site link. The in-app scanner also accepts raw staff codes.
export function gateCode(raw) {
  if (!raw) return null
  const value = raw.trim().replace(/[\s\u200B-\u200D\uFEFF]/g, '')
  const prefix = window.location.origin + '/scan#'
  const code = value.startsWith(prefix) ? value.slice(prefix.length) : value
  return /^parknear:v1:[a-zA-Z0-9_-]{32}$/.test(code) ? code : null
}

// Decode locally. Only the token string goes to the server.
async function readFrame(source) {
  const { default: jsQR } = await import('jsqr')
  const width = source.videoWidth || source.width
  const height = source.videoHeight || source.height
  const scale = Math.min(1, 1000 / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return jsQR(frame.data, frame.width, frame.height, { inversionAttempts: 'dontInvert' })?.data
}

function CameraReader({ found, stop }) {
  const video = useRef(null)
  useEffect(() => {
    let stopped = false,
      stream,
      timeout
    function cleanup() {
      stopped = true
      clearTimeout(timeout)
      stream?.getTracks().forEach((t) => t.stop())
    }
    async function tick() {
      if (stopped) return
      try {
        const code = video.current?.readyState >= 2 && (await readFrame(video.current))
        if (stopped) return
        if (code) {
          cleanup()
          found(code)
          return
        }
        timeout = setTimeout(tick, 230)
      } catch {
        if (!stopped) stop('Camera frame unavailable. Try a QR image instead.')
      }
    }
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
        if (stopped) return cleanup()
        video.current.srcObject = stream
        await video.current.play()
        tick()
      } catch {
        if (!stopped)
          stop('Camera unavailable. Allow camera access on localhost or HTTPS, or choose a QR image.')
      }
    }
    start()
    return cleanup
  }, [])
  return (
    <>
      <video className="gate-video" muted playsInline ref={video} aria-label="Gate scanner" />
      <p>Keep the full QR code in view.</p>
      <button type="button" className="btn" onClick={() => stop('')}>
        Stop camera
      </button>
    </>
  )
}
export default function ScanInput({ onCode, busy }) {
  const [camera, setCamera] = useState(false)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  function stop(reason) {
    setCamera(false)
    setError(reason)
  }
  function found(value) {
    stop('')
    const code = gateCode(value)
    if (!code)
      return setError(
        'Scan the entry or exit QR, or paste the complete gate code. Enter your vehicle number on the next screen.',
      )
    onCode(code)
  }
  async function pick(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 8 * 1024 * 1024) return setError('Choose an image under 8 MB.')
    setReading(true)
    let bitmap
    try {
      bitmap = await createImageBitmap(file)
      found(await readFrame(bitmap))
    } catch {
      setError('Could not read this image. Try a clear PNG or JPG.')
    } finally {
      bitmap?.close()
      setReading(false)
    }
  }
  return (
    <>
      <h2>Scan gate QR</h2>
      <p>
        Use the entry or exit code on the staff screen. Camera frames and images stay on this device.
      </p>
      {camera ? (
        <CameraReader found={found} stop={stop} />
      ) : (
        <>
          <button
            className="btn green"
            disabled={busy || reading}
            onClick={() => {
              setError('')
              setCamera(true)
            }}
          >
            <Camera size={19} />
            Start camera
          </button>
          <label>
            <span className="flex items-center gap-2">
              <ImageUp size={17} />
              Choose QR image
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={pick}
              disabled={busy || reading}
            />
          </label>
          <details>
            <summary>Paste a gate code</summary>
            <form
              className="stack mt-3"
              onSubmit={(e) => {
                e.preventDefault()
                found(e.currentTarget.elements.code.value)
              }}
            >
              <input
                name="code"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                onChange={() => setError('')}
                aria-label="Gate code"
                placeholder="parknear:v1:…"
                autoComplete="off"
                required
                maxLength={512}
              />
              <button className="btn navy" disabled={busy || reading}>
                Check code
              </button>
            </form>
          </details>
        </>
      )}
      {(busy || reading) && <p role="status">Checking code…</p>}
      <Notice error={error} />
    </>
  )
}
