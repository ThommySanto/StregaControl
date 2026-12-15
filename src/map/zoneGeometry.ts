import { POLVERIGI_MAP_ID, POLVERIGI_SIZE, ZONE_SHAPES } from './zoneShapes.ts'

type Point = readonly [number, number]
export type ZoneSuggestion =
  | { kind: 'zone'; name: string }
  | { kind: 'outside' }
  | { kind: 'boundary' }
  | { kind: 'unsupported' }

function distanceToSegment(p: Point, a: Point, b: Point) {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}

export function suggestZone(mapId: string, x: number, y: number): ZoneSuggestion {
  if (mapId !== POLVERIGI_MAP_ID || !Number.isFinite(x) || !Number.isFinite(y) ||
      x < 0 || x > 1 || y < 0 || y > 1) return { kind: 'unsupported' }
  const point: Point = [x * POLVERIGI_SIZE[0], y * POLVERIGI_SIZE[1]]
  const hits: string[] = []
  for (const [name, shape] of Object.entries(ZONE_SHAPES)) {
    let inside = false
    for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
      const a: Point = [shape[j][0] * POLVERIGI_SIZE[0], shape[j][1] * POLVERIGI_SIZE[1]]
      const b: Point = [shape[i][0] * POLVERIGI_SIZE[0], shape[i][1] * POLVERIGI_SIZE[1]]
      if (distanceToSegment(point, a, b) <= 1.8) return { kind: 'boundary' }
      if ((a[1] > point[1]) !== (b[1] > point[1]) &&
          point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside
    }
    if (inside) hits.push(name)
  }
  if (hits.length > 1) return { kind: 'boundary' }
  return hits.length ? { kind: 'zone', name: hits[0] } : { kind: 'outside' }
}
