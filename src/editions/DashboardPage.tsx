import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { useEdition } from './EditionContext'
import { useElements } from '@/elements/useElements'
import { CATEGORY_DEFS } from '@/elements/catalog'
import { supabase } from '@/db/supabaseClient'
import { useEffect, useState } from 'react'
import type { Zone } from '@/types'
import { ACTION_LABELS } from '@/organization/historyLabels'

export default function DashboardPage() {
  const { edition, loading, error } = useEdition()
  const { role } = useAuth()
  const [tasks,setTasks] = useState<{id:string;title:string}[]>([])
  const [recent,setRecent] = useState<{id:string;action:string;element_name:string | null;created_at:string}[]>([])
  const [summaryError,setSummaryError] = useState(false)
  const { elements, loading: elementsLoading, loadError } = useElements(edition?.id ?? null)
  const [zones, setZones] = useState<Zone[]>([])
  const [zoneError, setZoneError] = useState(false)
  useEffect(() => {
    let cancelled = false
    setZones([]); setZoneError(false)
    if (!edition) return
    void supabase.from('zones').select('*').eq('edition_id', edition.id).then(({ data, error: err }) => {
      if (!cancelled) { setZones((data ?? []) as Zone[]); setZoneError(Boolean(err)) }
    })
    return () => { cancelled = true }
  }, [edition])
  useEffect(() => {
    let cancelled = false
    setTasks([]); setRecent([]); setSummaryError(false)
    if (edition) void Promise.all([
      supabase.from('tasks').select('id,title').eq('edition_id',edition.id).eq('completed',false).limit(5),
      role === 'admin' || role === 'organizer'
        ? supabase.from('change_log').select('id,action,element_name,created_at').eq('edition_id',edition.id)
          .order('created_at',{ascending:false}).limit(5)
        : Promise.resolve({data:[],error:null}),
    ]).then(([t,h]) => {
      if (!cancelled) {
        setTasks(t.data ?? []); setRecent(h.data ?? []); setSummaryError(Boolean(t.error || h.error))
      }
    })
    return () => { cancelled = true }
  }, [edition, role])
  return <main className="page-content">
    <div className="page-heading"><div><p className="eyebrow">Notte delle Streghe · Polverigi</p>
      <h1>Dashboard</h1><p>Panoramica dell’edizione e delle risorse.</p></div>
      <div className="dashboard-actions">
        <Link to="/sopralluogo" className="primary-link">Avvia sopralluogo</Link>
        <Link to="/mappa" className="quiet-button">Apri mappa</Link>
      </div></div>
    {loading ? <p role="status">Caricamento edizioni…</p> : error ? <p role="alert">Impossibile caricare le edizioni.</p> :
      !edition ? <p>Nessuna edizione disponibile.</p> : <>
      <section className="surface"><p className="eyebrow">Edizione selezionata</p>
        <h2 className="text-xl font-semibold">{edition.name} {edition.year}</h2></section>
      {elementsLoading ? <p role="status">Caricamento inventario…</p> : loadError ? <p role="alert">{loadError}</p> : <>
        <section><h2 className="section-title">Quantità per categoria</h2>
          <div className="stat-grid">{CATEGORY_DEFS.map(c => <Link key={c.value} to={'/inventario?categoria=' + c.value} className="surface">
            <span className="category-dot" style={{ background: c.dot }} />
            <p className="muted">{c.label}</p>
            <strong className="stat-number">{elements.filter(el => el.category === c.value).reduce((sum, el) => sum + (el.quantity ?? 1), 0)}</strong>
          </Link>)}</div>
        </section>
        <section className="surface"><h2 className="section-title">Quantità per zona</h2>
          {zoneError ? <p role="alert">Impossibile caricare le zone.</p> : zones.length === 0 ? <p>Nessuna zona disponibile.</p> :
            zones.map(z => {
              const count = elements.filter(el => el.zone_id === z.id).reduce((sum, el) => sum + (el.quantity ?? 1), 0)
              return <div key={z.id} className="zone-row"><span>{z.name}</span>
                <div className="bar-track"><div style={{ width: (elements.length ? count / elements.reduce((sum, el) => sum + (el.quantity ?? 1), 0) * 100 : 0) + '%' }} /></div>
                <strong>{count}</strong></div>
            })}
        </section>
        <section className="surface"><h2 className="section-title">Attività da completare</h2>
          {summaryError ? <p role="alert">Riepilogo non disponibile.</p> :
            tasks.length ? <ul>{tasks.map(t => <li key={t.id}>{t.title}</li>)}</ul> : <p>Nessuna attività aperta.</p>}
          <Link to="/checklist" className="quiet-button">Apri checklist</Link>
        </section>
        {(role === 'admin' || role === 'organizer') && <section className="surface">
          <h2 className="section-title">Ultime modifiche</h2>
          {recent.length ? <ul>{recent.map(h => <li key={h.id}>{ACTION_LABELS[h.action] ?? 'Operazione'} · {h.element_name ?? 'Risorsa'} · {new Date(h.created_at).toLocaleString('it-IT')}</li>)}</ul> :
            <p>Nessuna modifica recente.</p>}
          <Link to="/storico" className="quiet-button">Apri storico</Link>
        </section>}
      </>}
    </>}
  </main>
}
