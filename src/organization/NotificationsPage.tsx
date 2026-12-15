import { useEffect, useState } from 'react'
import { supabase } from '@/db/supabaseClient'

interface Notice { id: string; message: string; created_at: string; read_at: string | null }
export default function NotificationsPage() {
  const [items,setItems] = useState<Notice[]>([])
  const [error,setError] = useState(false)
  const [revision,setRevision] = useState(0)
  useEffect(() => {
    let cancelled = false
    async function load() {
      const res = await supabase.from('notifications').select('*').order('created_at',{ascending:false}).limit(100)
      if (!cancelled) { setItems((res.data ?? []) as Notice[]); setError(Boolean(res.error)) }
    }
    void load()
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void load() },30000)
    return () => { cancelled = true; clearInterval(timer) }
  }, [revision])
  async function mark(id: string) {
    const { error: err } = await supabase.from('notifications').update({read_at:new Date().toISOString()}).eq('id',id)
    if (err) setError(true); else setRevision(n => n+1)
  }
  return <main className="page-content"><div className="page-heading"><h1>Notifiche</h1></div>
    {error ? <p role="alert">Notifiche non disponibili.</p> : items.length ? items.map(n =>
      <article key={n.id} className="surface"><strong>{n.message}</strong><p className="muted">{new Date(n.created_at).toLocaleString('it-IT')}</p>
        {!n.read_at && <button className="quiet-button" onClick={() => mark(n.id)}>Segna come letta</button>}</article>
    ) : <p>Nessuna notifica.</p>}
  </main>
}
