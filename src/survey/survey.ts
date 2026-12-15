import type { Category, MapElement, OrganizationStatus } from '@/types'

export type SurveyFilters = {
  query: string
  category: Category | ''
  status: OrganizationStatus | ''
}

// Keep the list independent of map zoom and marker clustering.
export function filterSurveyElements(
  elements: MapElement[], zoneId: string, filters: SurveyFilters,
): MapElement[] {
  const query = filters.query.trim().toLocaleLowerCase('it')
  return elements.filter(el =>
    (!zoneId || el.zone_id === zoneId) &&
    (!filters.category || el.category === filters.category) &&
    (!filters.status || el.status === filters.status) &&
    (!query || (el.name + ' ' + el.type).toLocaleLowerCase('it').includes(query)),
  ).sort((a, b) => a.name.localeCompare(b.name, 'it') || a.id.localeCompare(b.id))
}

export function canMarkReady(element: MapElement, mayEdit: boolean): boolean {
  return mayEdit && element.status !== 'pronto' &&
    element.status !== 'completato' && element.status !== 'annullato'
}

export function surveyProgress(elements: MapElement[], zoneId: string) {
  const active = elements.filter(el => (!zoneId || el.zone_id === zoneId) && el.status !== 'annullato')
  const ready = active.filter(el => el.status === 'pronto' || el.status === 'completato').length
  return { ready, total: active.length }
}
