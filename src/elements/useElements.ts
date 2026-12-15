import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/db/supabaseClient'
import type { Category, MapElement, OrganizationStatus } from '@/types'

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'
export interface NewElementInput {
  status?: OrganizationStatus
  assigned_to?: string | null
  category: Category
  type: string
  name: string
  notes: string | null
  x: number
  y: number
  zone_id: string | null
  quantity: number | null
  end_x?: number | null
  end_y?: number | null
}
export type UseElementsResult = ReturnType<typeof useElements>

export function useElements(editionId: string | null) {
  const [revision, setRevision] = useState(0)
  const [stale, setStale] = useState(false)
  const [elements, setElements] = useState<MapElement[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const busy = useRef(new Set<string>())
  const pending = useRef(0)

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const start = useCallback(() => {
    pending.current += 1
    if (timer.current) clearTimeout(timer.current)
    setSaveStatus('saving')
  }, [])
  const finish = useCallback((ok: boolean) => {
    pending.current = Math.max(0, pending.current - 1)
    if (!ok) { setSaveStatus('error'); return }
    if (pending.current) return
    setSaveStatus('saved')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setSaveStatus('idle'), 1800)
  }, [])

  useEffect(() => {
    let cancelled = false
    setElements([])
    setStale(false)
    setLoadError(null)
    if (!editionId) { setLoading(false); return }
    setLoading(true)
    async function load() {
      const { data, error } = await supabase.from('elements').select('*')
        .eq('edition_id', editionId!).order('created_at')
      if (cancelled) return
      if (error) setLoadError('Impossibile caricare gli elementi. Riprova.')
      else setElements((data as MapElement[]) ?? [])
      setLoading(false)
    }
    void load()
    return () => { cancelled = true }
  }, [editionId, revision])

  useEffect(() => {
    if (!editionId || loading || loadError) return
    let cancelled = false
    const signature = (rows: { id: string; updated_at: string }[]) =>
      rows.map(row => row.id + ':' + row.updated_at).sort().join('|')
    async function check() {
      if (document.visibilityState !== 'visible') return
      const { data, error } = await supabase.from('elements').select('id,updated_at').eq('edition_id', editionId)
      if (!cancelled && !error && signature(data ?? []) !== signature(elements)) setStale(true)
    }
    const timerId = setInterval(() => { void check() }, 30000)
    return () => { cancelled = true; clearInterval(timerId) }
  }, [editionId, elements, loading, loadError])

  const createElement = useCallback(async (input: NewElementInput): Promise<MapElement | null> => {
    if (!editionId) return null
    start()
    try {
      const { data, error } = await supabase.from('elements')
        .insert({ ...input, edition_id: editionId }).select('*').single()
      if (error || !data) { finish(false); return null }
      const row = data as MapElement
      setElements(prev => [...prev, row])
      finish(true)
      return row
    } catch { finish(false); return null }
  }, [editionId, start, finish])

  // Compare updated_at to avoid overwriting changes made by another user.
  const updateElement = useCallback(async (id: string, patch: Partial<NewElementInput>) => {
    const row = elements.find(el => el.id === id)
    if (!editionId || !row || busy.current.has(id)) return false
    busy.current.add(id)
    start()
    try {
      const { data, error } = await supabase.from('elements').update(patch)
        .eq('id', id).eq('edition_id', editionId).eq('updated_at', row.updated_at)
        .select('*').maybeSingle()
      if (error || !data) { finish(false); return false }
      setElements(prev => prev.map(el => el.id === id ? data as MapElement : el))
      finish(true)
      return true
    } catch { finish(false); return false }
    finally { busy.current.delete(id) }
  }, [elements, editionId, start, finish])

  const deleteElement = useCallback(async (id: string) => {
    const row = elements.find(el => el.id === id)
    if (!editionId || !row || busy.current.has(id)) return false
    busy.current.add(id)
    start()
    try {
      const { data, error } = await supabase.from('elements').delete()
        .eq('id', id).eq('edition_id', editionId).eq('updated_at', row.updated_at)
        .select('id').maybeSingle()
      if (error || !data) { finish(false); return false }
      setElements(prev => prev.filter(el => el.id !== id))
      finish(true)
      return true
    } catch { finish(false); return false }
    finally { busy.current.delete(id) }
  }, [elements, editionId, start, finish])

  const duplicateElement = useCallback(async (id: string): Promise<MapElement | null> => {
    const row = elements.find(el => el.id === id)
    if (!row) return null
    start()
    try {
      const { data, error } = await supabase.rpc('duplicate_element', { p_id: id, p_updated_at: row.updated_at }).single()
      if (error || !data) { finish(false); return null }
      const copy = data as MapElement
      setElements(prev => [...prev, copy])
      finish(true)
      return copy
    } catch { finish(false); return null }
  }, [elements, start, finish])

  const splitMaterial = useCallback(async (id: string, quantity: number, x: number, y: number, zone: string | null) => {
    const row = elements.find(e => e.id === id)
    if (!row) return false
    start()
    try {
      const { error } = await supabase.rpc('split_material', {
        p_id: id, p_updated_at: row.updated_at, p_quantity: quantity, p_x: x, p_y: y, p_zone: zone,
      })
      if (error) { finish(false); return false }
      finish(true); setRevision(n => n + 1); return true
    } catch { finish(false); return false }
  }, [elements, start, finish])

  const mergeMaterial = useCallback(async (target: string, source: string) => {
    const a = elements.find(e => e.id === target), b = elements.find(e => e.id === source)
    if (!a || !b) return false
    start()
    try {
      const { error } = await supabase.rpc('merge_material', {
        p_target: a.id, p_target_updated: a.updated_at, p_source: b.id, p_source_updated: b.updated_at,
      })
      if (error) { finish(false); return false }
      finish(true); setRevision(n => n + 1); return true
    } catch { finish(false); return false }
  }, [elements, start, finish])

  return { elements, loading, loadError, saveStatus, stale, refresh: () => setRevision(n => n + 1), createElement, updateElement, deleteElement, duplicateElement, splitMaterial, mergeMaterial }
}
