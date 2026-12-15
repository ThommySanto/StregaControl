import { STATUS_LABELS, type OrganizationStatus } from '@/types'
import type { Zone } from '@/types'
import { CATEGORY_DEFS, getTypeDef } from '@/elements/catalog'

export const ACTION_LABELS: Record<string, string> = {
  create: 'Creazione', update: 'Modifica', move: 'Spostamento', delete: 'Eliminazione',
  duplicate: 'Duplicazione', invite: 'Invito', activate_invite: 'Attivazione invito',
  set_role: 'Modifica permessi', revoke: 'Revoca',
  password_reset_requested: 'Ripristino password richiesto', password_reset_completed: 'Password ripristinata',
}
export const RESOURCE_LABELS: Record<string, string> = {
  elements: 'Elemento', poi: 'Punto di interesse', zones: 'Zona', editions: 'Edizione',
}
type Data = Record<string, unknown> | null
export function describeChanges(before: Data, after: Data, zones: Zone[], names: Record<string, string>): string[] {
  const fields: Record<string, string> = {
    name: 'Nome', notes: 'Note', quantity: 'Quantità', status: 'Stato', category: 'Categoria',
    type: 'Tipo', zone_id: 'Zona', assigned_to: 'Responsabile', description: 'Descrizione',
    opening_hours: 'Orari', icon: 'Tipologia', year: 'Anno', archived_at: 'Archivio',
  }
  function display(key: string, value: unknown): string {
    if (value == null || value === '') return 'Non indicato'
    if (key === 'zone_id') return zones.find(z => z.id === value)?.name ?? 'Zona non disponibile'
    if (key === 'assigned_to') return names[String(value)] ?? 'Membro senza nickname'
    if (key === 'status') return STATUS_LABELS[value as OrganizationStatus] ?? 'Stato non disponibile'
    if (key === 'category') return CATEGORY_DEFS.find(c => c.value === value)?.label ?? String(value)
    if (key === 'type') {
      for (const category of CATEGORY_DEFS) {
        const type = getTypeDef(category.value, String(value))
        if (type) return type.label
      }
    }
    if (key === 'archived_at') return value ? 'Archiviata' : 'Attiva'
    return String(value)
  }
  const result: string[] = []
  for (const [key, label] of Object.entries(fields)) {
    if (!(key in (before ?? {})) && !(key in (after ?? {}))) continue
    const a = before?.[key], b = after?.[key]
    if (a === b) continue
    if (before && after) result.push(`${label}: ${display(key, a)} → ${display(key, b)}`)
    else result.push(`${label}: ${display(key, after ? b : a)}`)
  }
  if (before && after && (before.x !== after.x || before.y !== after.y ||
    before.end_x !== after.end_x || before.end_y !== after.end_y)) result.push('Posizione sulla mappa aggiornata')
  return result
}
