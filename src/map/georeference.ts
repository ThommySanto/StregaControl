// Local tangent-plane approximation for the small Polverigi map.
export interface ControlPoint {
  x: number
  y: number
  lat: number
  lon: number
  kind: 'fit' | 'check'
  label: string
}

export interface Calibration {
  points: ControlPoint[]
  origin: { lat: number; lon: number }
  east: [number, number, number]
  north: [number, number, number]
  checkError: number
  hull: { x: number; y: number }[]
}

const R = 6371008.8
const RAD = Math.PI / 180
export const MAX_CHECK_ERROR = 15

function valid(p: ControlPoint) {
  return p && [p.x, p.y, p.lat, p.lon].every(Number.isFinite) &&
    p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 &&
    Math.abs(p.lat) < 85 && Math.abs(p.lon) <= 180 &&
    (p.kind === 'fit' || p.kind === 'check') && typeof p.label === 'string'
}

function metres(p: { lat: number; lon: number }, origin: { lat: number; lon: number }) {
  return [(p.lon - origin.lon) * RAD * R * Math.cos(origin.lat * RAD), (p.lat - origin.lat) * RAD * R]
}

// Solve the 3x3 normal equations with pivoting. Reject degenerate control points.
function fit(points: ControlPoint[], values: number[]): [number, number, number] | null {
  const m = Array.from({ length: 3 }, () => [0, 0, 0, 0])
  points.forEach((p, i) => {
    const v = [1, p.x, p.y]
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) m[r][c] += v[r] * v[c]
      m[r][3] += v[r] * values[i]
    }
  })
  for (let c = 0; c < 3; c++) {
    let pivot = c
    for (let r = c + 1; r < 3; r++) if (Math.abs(m[r][c]) > Math.abs(m[pivot][c])) pivot = r
    if (Math.abs(m[pivot][c]) < 1e-10) return null
    ;[m[c], m[pivot]] = [m[pivot], m[c]]
    const div = m[c][c]
    for (let j = c; j < 4; j++) m[c][j] /= div
    for (let r = 0; r < 3; r++) if (r !== c) {
      const factor = m[r][c]
      for (let j = c; j < 4; j++) m[r][j] -= factor * m[c][j]
    }
  }
  return [m[0][3], m[1][3], m[2][3]]
}

function value(coeff: [number, number, number], x: number, y: number) {
  return coeff[0] + coeff[1] * x + coeff[2] * y
}

type XY = { x: number; y: number }
function cross(o: XY, a: XY, b: XY) {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
}
function hull(points: XY[]) {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  function half(list: XY[]) {
    const out: XY[] = []
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop()
      out.push(p)
    }
    return out.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}
function inside(polygon: XY[], p: XY) {
  return polygon.length >= 3 && polygon.every((a, i) => cross(a, polygon[(i + 1) % polygon.length], p) >= -1e-10)
}

export function calibrate(points: ControlPoint[]): Calibration | null {
  if (!Array.isArray(points) || points.length > 100 || !points.every(valid)) return null
  const training = points.filter(p => p.kind === 'fit')
  const checks = points.filter(p => p.kind === 'check')
  if (training.length < 3 || checks.length < 2) return null
  for (let i = 0; i < points.length; i++) for (let j = 0; j < i; j++) {
    if (Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y) < 1e-5 ||
      Math.hypot(...metres(points[i], points[j])) < 0.1) return null
  }
  const area = hull(training)
  if (area.length < 3 || checks.some(p => !inside(area, p))) return null
  const origin = { lat: training[0].lat, lon: training[0].lon }
  // This approximation is only intended for a local map.
  const xy = training.map(p => metres(p, origin))
  if (points.some(p => Math.hypot(...metres(p, origin)) > 20000)) return null
  const east = fit(training, xy.map(p => p[0]))
  const north = fit(training, xy.map(p => p[1]))
  if (!east || !north || Math.abs(east[1] * north[2] - east[2] * north[1]) < 1e-6) return null
  const errors = checks.map(p => {
    const [e, n] = metres(p, origin)
    return Math.hypot(value(east, p.x, p.y) - e, value(north, p.x, p.y) - n)
  })
  return {
    points, origin, east, north, checkError: Math.max(...errors),
    hull: area,
  }
}

export function toMapPosition(cal: Calibration, lat: number, lon: number) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null
  const [e, n] = metres({ lat, lon }, cal.origin)
  const [a, b, c] = cal.east, [d, f, g] = cal.north
  const det = b * g - c * f
  if (Math.abs(det) < 1e-6) return null
  const x = ((e - a) * g - c * (n - d)) / det
  const y = (b * (n - d) - f * (e - a)) / det
  if (!inside(cal.hull, { x, y })) return null
  return { x, y, // normalized map displacement per metre
    dxEast: g / det, dyEast: -f / det, dxNorth: -c / det, dyNorth: b / det }
}
