// Tipi condivisi, allineati allo schema del database (vedi README).
// Verranno affinati man mano che implementiamo ogni modulo.

export type Category = 'allestimento' | 'elettrico' | 'audio' | 'luci'

export interface Edition {
  gps_enabled?: boolean
  archived_at?: string | null
  id: string
  name: string
  year: number
  base_map_id: string
  created_at: string
  updated_at: string
}

export interface Zone {
  id: string
  edition_id: string
  name: string
  center_x: number
  center_y: number
  zoom_level: number
}

export interface Poi {
  opening_hours: string | null
  updated_at: string
  id: string
  edition_id: string
  zone_id: string | null
  name: string
  icon: string
  description: string | null
  x: number
  y: number
}

export interface MapElement {
  end_x?: number | null
  end_y?: number | null
  status: OrganizationStatus
  assigned_to: string | null
  id: string
  edition_id: string
  zone_id: string | null
  category: Category
  type: string
  name: string
  notes: string | null
  x: number
  y: number
  quantity: number | null
  created_at: string
  updated_at: string
}

export type OrganizationStatus = 'da_valutare' | 'pianificato' | 'confermato' | 'pronto' | 'completato' | 'annullato'
export const STATUS_LABELS: Record<OrganizationStatus, string> = {
  da_valutare: 'Da valutare', pianificato: 'Pianificato', confermato: 'Confermato',
  pronto: 'Pronto', completato: 'Completato', annullato: 'Annullato',
}
