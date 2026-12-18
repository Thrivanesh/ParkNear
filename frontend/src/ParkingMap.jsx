import { useEffect, useRef, useState } from 'react'
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  CircleMarker,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import L from 'leaflet'
import { Link } from 'react-router-dom'
import { Photo, status, Trust } from './ui'
const nagpur = [21.1458, 79.0882]
function View({ points, position, pick }) {
  const popup = useRef(null)
  const map = useMapEvents({
    click: (e) => pick?.([+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)]),
    popupopen: (e) => {
      popup.current = e.popup
    },
    popupclose: () => {
      popup.current = null
    },
  })
  // Availability sorting changes during polling. Refit only if the set of pins changes.
  const bounds = JSON.stringify(points.sort((a, b) => a[0] - b[0] || a[1] - b[1]))
  useEffect(() => {
    const locations = JSON.parse(bounds)
    if (position) locations.push(position)
    if (!pick && locations.length)
      map.fitBounds(locations, { padding: [42, 54], maxZoom: 16, animate: false })
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ pan: false })
      if (!pick && !popup.current && locations.length)
        map.fitBounds(locations, { padding: [42, 54], maxZoom: 16, animate: false })
      popup.current?.update()
    })
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map, bounds, pick, position])
  return null
}
function Pin({ p, select, selected, clearSelection, lift }) {
  const ref = useRef(),
    map = useMap()
  const [tone, label] = status(p)
  useEffect(() => {
    if (selected) {
      map.panTo([p.latitude, p.longitude], { animate: false })
      ref.current.openPopup()
    }
  }, [selected, map, p.latitude, p.longitude])
  const icon = L.divIcon({
    className: '',
    html: `<div class="pin ${tone} ${selected ? 'chosen' : ''}" data-free="${Number(p.available_slots)}">₹${Number(p.price_per_hour)}</div>${lift ? '<span class="pin-stem" style="height:' + lift + 'px"></span>' : ''}`,
    iconSize: [60, 32],
    iconAnchor: [30, 36 + lift],
    popupAnchor: [0, -36 - lift],
  })
  return (
    <Marker
      ref={ref}
      title={p.name}
      position={[p.latitude, p.longitude]}
      icon={icon}
      zIndexOffset={selected ? 1000 : 0}
      eventHandlers={{
        click: () => select?.(p),
        popupclose: () => {
          if (selected) clearSelection?.(p.id)
        },
      }}
    >
      <Popup>
        <div className="popup">
          <Photo p={p} />
          <strong>{p.name}</strong>
          <div>
            ₹{p.price_per_hour}/hr · {p.available_slots}/{p.total_slots} free · {label}
          </div>
          <Trust p={p} />
          <Link to={'/parking/' + p.id}>View details →</Link>
        </div>
      </Popup>
    </Marker>
  )
}
function PriceMarkers({ spots, selected, select, clearSelection }) {
  const map = useMap()
  const [zoom, setZoom] = useState(map.getZoom())
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) })
  // Keep the anchor at the actual coordinate while separating nearby price tags.
  const placed = []
  return [...spots]
    .sort((a, b) => a.latitude - b.latitude || a.id - b.id)
    .map((p) => {
      const point = map.project([p.latitude, p.longitude], zoom)
      let top = point.y
      for (const prior of placed) {
        if (Math.abs(prior.x - point.x) < 64) top = Math.min(top, prior.y - 38)
      }
      const lift = Math.min(72, Math.ceil(point.y - top))
      placed.push({ x: point.x, y: point.y - lift })
      return (
        <Pin
          p={p}
          key={p.id}
          selected={selected === p.id}
          select={select}
          clearSelection={clearSelection}
          lift={lift}
        />
      )
    })
}
export default function ParkingMap({
  spots = [],
  selected,
  select,
  clearSelection,
  position,
  pick,
  point,
}) {
  const [failed, setFailed] = useState(false)
  return (
    <div className="mapbox">
      <MapContainer center={point || nagpur} zoom={point ? 15 : 13} zoomSnap={0.25}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          eventHandlers={{ tileerror: () => setFailed(true) }}
        />
        <View points={spots.map((p) => [p.latitude, p.longitude])} position={position} pick={pick} />
        <PriceMarkers
          spots={spots}
          selected={selected}
          select={select}
          clearSelection={clearSelection}
        />
        {(position || point) && (
          <CircleMarker
            center={point || position}
            radius={9}
            pathOptions={{ fillColor: '#2563eb', fillOpacity: 1, color: 'white' }}
          />
        )}
      </MapContainer>
      {failed && <small className="tile-warning">Some map tiles unavailable</small>}
    </div>
  )
}
