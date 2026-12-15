import type { SaveStatus } from '@/elements/useElements'

export function SaveStatusBadge({ status }: { status: SaveStatus }) {
  if (status === 'idle') return null
  const config = {
    saving: { text: 'Salvataggio…', cls: 'bg-gray-100 text-gray-700' },
    saved: { text: 'Salvato', cls: 'bg-emerald-50 text-emerald-700' },
    error: { text: 'Salvataggio non riuscito. Verifica connessione e conflitti.', cls: 'bg-red-50 text-red-700' },
  }[status]
  return <span role="status" className={`rounded-full px-2.5 py-1 text-xs font-medium ${config.cls}`}>{config.text}</span>
}
