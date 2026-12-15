import { createElement, type ReactNode } from 'react'

export interface ParsedBaseMap {
  width: number
  height: number
  artwork: ReactNode
}

// Only inert SVG primitives are rendered. Never insert database markup into the DOM.
const tags = new Set(['g', 'rect', 'path', 'circle', 'ellipse', 'line', 'polygon', 'polyline', 'text', 'tspan'])
const attributes: Record<string, string> = {
  x: 'x', y: 'y', x1: 'x1', y1: 'y1', x2: 'x2', y2: 'y2',
  cx: 'cx', cy: 'cy', r: 'r', rx: 'rx', ry: 'ry', width: 'width', height: 'height',
  d: 'd', points: 'points', fill: 'fill', stroke: 'stroke', opacity: 'opacity',
  'fill-opacity': 'fillOpacity', 'stroke-opacity': 'strokeOpacity',
  'stroke-width': 'strokeWidth', 'stroke-linecap': 'strokeLinecap',
  'stroke-linejoin': 'strokeLinejoin', transform: 'transform',
  'font-size': 'fontSize', 'font-weight': 'fontWeight', 'text-anchor': 'textAnchor',
}

// Known cartographic styles are mapped to fixed presentation attributes.
const mapStyles: Record<string, Record<string, string | number>> = {
  building: { fill: '#e4ddd3', stroke: '#c9bfae', strokeWidth: 0.4 },
  road: { fill: 'none', stroke: '#f7f5f1', strokeLinecap: 'round', strokeLinejoin: 'round' },
  'road-outline': { fill: 'none', stroke: '#c7c2b8', strokeLinecap: 'round', strokeLinejoin: 'round' },
  footway: { fill: 'none', stroke: '#cfcabe', strokeLinecap: 'round', strokeLinejoin: 'round', strokeDasharray: '1.2,1.4' },
  label: { fontFamily: 'Arial, sans-serif', fill: '#6b6459' },
}

function renderNode(node: Node, key: number, depth = 0): ReactNode {
  if (depth > 64) return null
  if (node.nodeType === Node.TEXT_NODE) return node.textContent
  if (!(node instanceof Element) || !tags.has(node.localName)) return null
  const props: Record<string, string | number> = { key }
  for (const attr of Array.from(node.attributes)) {
    const name = attributes[attr.name]
    const value = attr.value.trim()
    // Paints may be plain colors only. Disallow URL references and CSS functions.
    if (!name || value.length > 100000 || /[<>;&\\]/.test(value)) continue
    if ((attr.name === 'fill' || attr.name === 'stroke') &&
        !/^(?:none|transparent|currentColor|#[0-9a-fA-F]{3,8}|[a-zA-Z]+)$/.test(value)) continue
    if (/url\s*\(|javascript\s*:|data\s*:/i.test(value)) continue
    props[name] = value
  }
  for (const name of (node.getAttribute('class') ?? '').split(/\s+/)) {
    if (Object.prototype.hasOwnProperty.call(mapStyles, name)) Object.assign(props, mapStyles[name])
  }
  return createElement(node.localName, props, ...Array.from(node.childNodes, (child, i) => renderNode(child, i, depth + 1)))
}

export function parseBaseMapSvg(svgString: string): ParsedBaseMap {
  const empty = { width: 1000, height: 1000, artwork: null }
  if (svgString.length > 2_000_000 || /<!DOCTYPE|<!ENTITY/i.test(svgString)) return empty
  const doc = new DOMParser().parseFromString(svgString, 'image/svg+xml')
  const root = doc.documentElement
  if (root.localName !== 'svg' || doc.querySelector('parsererror')) return empty
  const box = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number)
  const width = box.length === 4 ? box[2] : Number(root.getAttribute('width'))
  const height = box.length === 4 ? box[3] : Number(root.getAttribute('height'))
  if ((box.length === 4 && (box[0] !== 0 || box[1] !== 0)) ||
      !Number.isFinite(width) || !Number.isFinite(height) ||
      width <= 0 || height <= 0 || width > 100000 || height > 100000) return empty
  return { width, height, artwork: Array.from(root.childNodes, (node, i) => renderNode(node, i)) }
}
