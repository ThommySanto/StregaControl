import type { Category } from '@/types'

export interface ElementTypeDef {
  value: string
  label: string
  icon: string
  hasQuantity?: boolean
}
export interface CategoryDef {
  value: Category
  label: string
  icon: string
  color: string
  dot: string
  types: ElementTypeDef[]
}
const material = (value: string, label: string): ElementTypeDef => ({
  value, label, icon: value, hasQuantity: true,
})
export const CATEGORY_DEFS: CategoryDef[] = [
  { value: 'allestimento', label: 'Allestimento', icon: 'allestimento', color: 'bg-violet-600', dot: '#7c3aed',
    types: [material('gazebo','Gazebo'), material('tavolo','Tavolo'), material('sedia','Sedia'),
      material('transenna','Transenna'), material('palco','Palco o pedana'), material('banchetto','Banchetto'),
      material('segnaletica','Segnaletica')] },
  { value: 'elettrico', label: 'Elettrico', icon: 'elettrico', color: 'bg-orange-600', dot: '#EA580C',
    types: [material('passacavi','Passacavi')] },
  { value: 'audio', label: 'Audio', icon: 'audio', color: 'bg-sky-600', dot: '#0284c7',
    types: [material('cassa','Cassa')] },
  { value: 'luci', label: 'Luci', icon: 'luci', color: 'bg-yellow-500', dot: '#EAB308',
    types: [material('faretto_piccolo','Faretto piccolo'), material('faretto_grande','Faretto grande'),
      material('barra_led','Barra LED'), material('smart_bat','Smart Bat'),
      material('macchina_fumo','Macchina del fumo'), material('testa_mobile_piccola','Testa mobile piccola')] },
]
// Historic types remain readable and editable in their original category.
const legacy: Record<string, ElementTypeDef> = {
  scenografia: { value: 'scenografia', label: 'Scenografia', icon: 'scenografia', hasQuantity: true },
  faretto: { value: 'faretto', label: 'Faretto (precedente)', icon: 'faretto', hasQuantity: true },
  strip_led: { value: 'strip_led', label: 'Strip LED (precedente)', icon: 'strip_led', hasQuantity: true },
  punto_luce: { value: 'punto_luce', label: 'Punto luce', icon: 'punto_luce', hasQuantity: true },
  altra_luce: { value: 'altra_luce', label: 'Altra luce', icon: 'altra_luce', hasQuantity: true },
  apparecchiatura: { value: 'apparecchiatura', label: 'Apparecchiatura', icon: 'apparecchiatura', hasQuantity: true },
  punto_alimentazione: { value: 'punto_alimentazione', label: 'Punto di alimentazione', icon: 'punto_alimentazione', hasQuantity: true },
  altra_utenza: { value: 'altra_utenza', label: 'Altra utenza', icon: 'altra_utenza', hasQuantity: true },
  macchina_fumo: { value: 'macchina_fumo', label: 'Macchina del fumo', icon: 'macchina_fumo', hasQuantity: true },
}
export function getCategoryDef(category: Category): CategoryDef {
  return CATEGORY_DEFS.find(c => c.value === category)!
}
export function getTypeDef(category: Category, type: string): ElementTypeDef | undefined {
  return getCategoryDef(category).types.find(t => t.value === type) ?? legacy[type]
}
export function getTypeIcon(category: Category, type: string): string {
  return getTypeDef(category, type)?.icon ?? getCategoryDef(category).icon
}
