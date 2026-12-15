import type { MapElement } from '@/types'

// Screen-space proximity only. Stored coordinates and quantities are untouched.
export function groupMaterials(items: MapElement[], width: number, height: number, distance: number): MapElement[][] {
  if (!(distance > 0) || !Number.isFinite(distance)) return items.map(item => [item])
  const parents = items.map((_, i) => i)
  const cells = new Map<string, number[]>()
  function root(i: number): number {
    while (parents[i] !== i) { parents[i] = parents[parents[i]]; i = parents[i] }
    return i
  }
  items.forEach((item, i) => {
    const x = item.x * width, y = item.y * height
    const cx = Math.floor(x / distance), cy = Math.floor(y / distance)
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const j of cells.get((cx + dx) + ':' + (cy + dy)) ?? []) {
        const other = items[j]
        if (Math.hypot(x - other.x * width, y - other.y * height) <= distance) parents[root(i)] = root(j)
      }
    }
    const key = cx + ':' + cy
    cells.set(key, [...(cells.get(key) ?? []), i])
  })
  const groups = new Map<number, MapElement[]>()
  items.forEach((item, i) => { const r = root(i); groups.set(r, [...(groups.get(r) ?? []), item]) })
  return [...groups.values()]
}
