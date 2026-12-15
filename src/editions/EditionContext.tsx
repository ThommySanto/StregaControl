import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from '@/db/supabaseClient'
import type { Edition } from '@/types'

interface EditionContextValue {
  edition: Edition | null
  editions: Edition[]
  archivedEditions: Edition[]
  selectEdition: (id: string) => void
  loading: boolean
  error: boolean
  refresh: () => void
}
const EditionContext = createContext<EditionContextValue | null>(null)

export function EditionProvider({ children }: { children: ReactNode }) {
  const [editions, setEditions] = useState<Edition[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let cancelled = false
    setLoading(true); setError(false)
    async function load() {
      try {
        const { data, error: err } = await supabase.from('editions').select('*').order('year', { ascending: false })
        if (cancelled) return
        setError(Boolean(err))
        setEditions((data ?? []) as Edition[])
      } catch { if (!cancelled) setError(true) }
      finally { if (!cancelled) setLoading(false) }
    }
    void load()
    return () => { cancelled = true }
  }, [revision])
  const active = editions.filter(e => !e.archived_at)
  const archived = editions.filter(e => e.archived_at)
  const edition = active.find(e => e.id === selected) ?? active[0] ?? null
  return <EditionContext.Provider value={{
    edition, editions: active, archivedEditions: archived, loading, error,
    selectEdition: id => { if (active.some(e => e.id === id)) setSelected(id) },
    refresh: () => setRevision(n => n + 1),
  }}>{children}</EditionContext.Provider>
}
export function useEdition() {
  const value = useContext(EditionContext)
  if (!value) throw new Error('EditionProvider required')
  return value
}
