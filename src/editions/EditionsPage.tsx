import { BaselinePanel } from './BaselinePanel'
import { useState, type FormEvent } from 'react'
import { useEdition } from './EditionContext'
import { useAuth } from '@/auth/AuthContext'
import { supabase } from '@/db/supabaseClient'
import { CATEGORY_DEFS } from '@/elements/catalog'
import type { Category } from '@/types'
import { POLVERIGI_MAP_ID } from '@/map/zoneShapes'

export default function EditionsPage() {
  const { editions, archivedEditions, edition, selectEdition, refresh } = useEdition()
  const { role } = useAuth()
  const canManage = role === 'admin' || role === 'organizer'
  const [name, setName] = useState('')
  const [year, setYear] = useState('')
  const [source, setSource] = useState('')
  const [model, setModel] = useState<'standard' | 'gps'>('standard')
  const [categories, setCategories] = useState<Category[]>(CATEGORY_DEFS.map(c => c.value))
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [compare, setCompare] = useState('')
  const [comparison, setComparison] = useState<string | null>(null)

  async function archive(id: string, archived: boolean) {
    if (!window.confirm(archived ? 'Eliminare questa edizione dagli elenchi attivi? Potrai ripristinarla.' : 'Ripristinare questa edizione?')) return
    setBusy(true); setMessage('')
    try {
      const { error } = await supabase.rpc('set_edition_archived', { p_id: id, p_archived: archived })
      if (error) { setMessage('Operazione non riuscita.'); return }
      refresh(); setMessage(archived ? 'Edizione archiviata.' : 'Edizione ripristinata.')
    } catch { setMessage('Connessione non disponibile.') }
    finally { setBusy(false) }
  }

  async function create(e: FormEvent) {
    e.preventDefault(); setMessage('')
    const parsedYear = Number(year)
    if (!name.trim() || !Number.isInteger(parsedYear) || parsedYear < 1900 || parsedYear > 9999) {
      setMessage('Inserisci un nome e un anno valido.'); return
    }
    if ([...editions, ...archivedEditions].some(item => item.year === parsedYear)) {
      setMessage('Esiste già un’edizione per questo anno, anche se archiviata. Selezionala o ripristinala.'); return
    }
    setBusy(true)
    try {
      const { data: id, error } = await supabase.rpc(model === 'gps' ? 'create_gps_edition' : 'create_edition', {
        p_name: name.trim(), p_year: parsedYear, p_base_map: source ? null : POLVERIGI_MAP_ID,
        p_source: source || null, p_categories: source ? categories : [],
      })
      if (error || !id) {
        setMessage(error?.code === '23505' ? 'Esiste già un’edizione per questo anno.' :
          error?.code === '42501' ? 'Non hai il permesso di creare edizioni.' :
          error?.code === '23503' ? 'La base cartografica richiesta non è disponibile. Contatta un amministratore.' :
          'Creazione non riuscita. Riprova o contatta un amministratore.'); return
      }
      setName(''); setYear(''); setSource(''); setModel('standard'); selectEdition(id as string); refresh(); setMessage('Edizione creata e selezionata.')
    } catch { setMessage('Connessione non disponibile.') }
    finally { setBusy(false) }
  }
  async function compareEditions() {
    if (!edition || !compare) return
    setComparison('Caricamento…')
    const results = await Promise.all([edition.id, compare].map(id =>
      supabase.from('elements').select('id,category,quantity').eq('edition_id', id)))
    if (results.some(r => r.error)) { setComparison('Confronto non disponibile.'); return }
    setComparison(CATEGORY_DEFS.map(c => {
      const a = results[0].data?.filter(x => x.category === c.value).reduce((sum, x) => sum + (x.quantity ?? 1), 0) ?? 0
      const b = results[1].data?.filter(x => x.category === c.value).reduce((sum, x) => sum + (x.quantity ?? 1), 0) ?? 0
      return c.label + ': ' + a + ' / ' + b
    }).join(' · '))
  }

  return <main className="page-content">
    <div className="page-heading"><div><p className="eyebrow">Pianificazione</p><h1>Edizioni</h1></div></div>
    <section className="surface"><h2 className="section-title">Edizioni disponibili</h2>
      {editions.length ? editions.map(e => <div key={e.id} className="flex items-center justify-between gap-3 border-b border-slate-600 py-3">
        <span>{e.name} {e.year}</span><div className="flex flex-wrap gap-3"><button className="quiet-button" onClick={() => selectEdition(e.id)}>
          {edition?.id === e.id ? 'Selezionata' : 'Seleziona'}</button>
          {canManage && <button className="quiet-button" disabled={busy} onClick={() => archive(e.id, true)}>Elimina</button>}</div>
      </div>) : <p>Nessuna edizione.</p>}
    </section>
    {canManage && archivedEditions.length > 0 && <section className="surface">
      <h2 className="section-title">Edizioni archiviate</h2>
      {archivedEditions.map(e => <div key={e.id} className="flex justify-between gap-3 py-2">
        <span>{e.name} {e.year}</span><button className="quiet-button" disabled={busy} onClick={() => archive(e.id, false)}>Ripristina</button>
      </div>)}
    </section>}
    {canManage && <form className="surface form-stack" onSubmit={create}>
      <h2 className="section-title">Crea edizione</h2>
      <label>Nome<input required maxLength={200} value={name} onChange={e => setName(e.target.value)} /></label>
      <label>Anno<input required type="number" min={1900} max={9999} value={year} onChange={e => setYear(e.target.value)} /></label>
      <label>Modello<select value={model} onChange={e => setModel(e.target.value as 'standard' | 'gps')}>
        <option value="standard">Standard</option><option value="gps">Con GPS (sperimentale)</option>
      </select></label>
      {model === 'gps' && <p className="muted">Attiva la posizione su questa edizione dopo la calibrazione della mappa da parte di un amministratore.</p>}
      <label>Copia da<select value={source} onChange={e => setSource(e.target.value)}>
        <option value="">Nuova edizione vuota</option>{editions.filter(e => e.base_map_id === POLVERIGI_MAP_ID).map(e => <option key={e.id} value={e.id}>{e.name} {e.year}</option>)}
      </select></label>
      {!source ? <p className="muted">Base cartografica Polverigi con confini.</p> : <fieldset><legend>Categorie da copiare</legend><p className="muted">Posizioni e quantità vengono copiate. Stato e responsabile ripartono dai valori predefiniti per la nuova edizione.</p>{CATEGORY_DEFS.map(c =>
        <label key={c.value} className="inline-check"><input type="checkbox" checked={categories.includes(c.value)}
          onChange={e => setCategories(prev => e.target.checked ? [...prev, c.value] : prev.filter(x => x !== c.value))} />{c.label}</label>)}</fieldset>}
      <button disabled={busy} className="primary-link">Crea edizione</button>
      {message && <p role="status">{message}</p>}
    </form>}
    {edition && <section className="surface form-stack"><h2 className="section-title">Confronta quantità per categoria</h2>
      <select aria-label="Edizione da confrontare" value={compare} onChange={e => { setCompare(e.target.value); setComparison(null) }}>
        <option value="">Seleziona edizione</option>{editions.filter(e => e.id !== edition.id).map(e => <option key={e.id} value={e.id}>{e.name} {e.year}</option>)}
      </select><button disabled={!compare} className="primary-link" onClick={compareEditions}>Confronta</button>
      {comparison && <p role="status">{comparison}</p>}
    </section>}
    <BaselinePanel />
    {!canManage && message && <p role="status">{message}</p>}
  </main>
}
