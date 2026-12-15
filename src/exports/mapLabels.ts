export interface LabelInput { x: number; y: number }
export interface MapLabel { x: number; y: number; labelX: number; labelY: number; number: number }

// Keep the anchor fixed and displace only the printed labels when they collide.
export function layoutMapLabels(items: LabelInput[], width: number, height: number, radius: number): MapLabel[] {
  const placed: MapLabel[] = []
  for (const [index, item] of items.entries()) {
    const x = item.x * width, y = item.y * height
    let labelX = x, labelY = y
    const available = (a: number, b: number) => a >= radius && b >= radius &&
      a <= width - radius && b <= height - radius &&
      placed.every(p => Math.hypot(p.labelX - a, p.labelY - b) >= radius * 2.3)
    if (!available(labelX, labelY)) {
      search: for (let ring = 1; ring <= 12; ring++) {
        for (let step = 0; step < 16; step++) {
          const angle = step * Math.PI / 8
          const a = x + Math.cos(angle) * radius * 2.5 * ring
          const b = y + Math.sin(angle) * radius * 2.5 * ring
          if (available(a, b)) { labelX = a; labelY = b; break search }
        }
      }
    }
    placed.push({ x, y, labelX, labelY, number: index + 1 })
  }
  return placed
}
