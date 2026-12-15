import type { ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { BrandMark } from '@/ui/BrandMark'
import { useAuth } from '@/auth/AuthContext'
import { EditionProvider, useEdition } from '@/editions/EditionContext'
import { useMemberNames } from '@/auth/useMemberNames'
import { supabase } from '@/db/supabaseClient'

const paths: Record<string, string> = {
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M9 3h6l1 3 3 2 3 1v6l-3 1-3 2-1 3H9l-1-3-3-2-3-1V9l3-1 3-2z',
  inventory: 'M4 5h16v15H4z M4 10h16 M9 5v15',
  editions: 'M4 5h16v15H4z M8 3v4 M16 3v4 M4 10h16',
  tasks: 'M4 6l2 2 4-4 M12 6h8 M4 14l2 2 4-4 M12 14h8',
  poi: 'M12 22s7-7 7-13a7 7 0 0 0-14 0c0 6 7 13 7 13z M12 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
  history: 'M3 12a9 9 0 1 0 3-7 M3 3v6h6 M12 7v5l3 2',
  exports: 'M12 3v12 M7 10l5 5 5-5 M4 17v4h16v-4',
  bell: 'M5 17h14l-2-3V9a5 5 0 0 0-10 0v5z M10 20h4',
  dashboard: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
  users: 'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 4a4 4 0 0 1 0 8 M20 21v-2a4 4 0 0 0-3-4',
}
export function NavIcon({ name }: { name: string }) {
  return <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name] ?? paths.dashboard} />
  </svg>
}
function ShellContent({ children }: { children: ReactNode }) {
  const { role, session, signOut } = useAuth()
  const names = useMemberNames()
  const [needsNickname, setNeedsNickname] = useState(false)
  useEffect(() => {
    let active = true
    async function check() {
      const { data, error } = await supabase.rpc('my_nickname')
      if (active) setNeedsNickname(!error && !data)
    }
    void check()
    window.addEventListener('strega:nickname-updated', check)
    return () => { active = false; window.removeEventListener('strega:nickname-updated', check) }
  }, [session])
  const { editions, edition, selectEdition } = useEdition()
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const sidebar = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!menuOpen) return
    closeButton.current?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { setMenuOpen(false); menuButton.current?.focus() }
      if (e.key === 'Tab') {
        const items = sidebar.current?.querySelectorAll<HTMLElement>('a, button:not([disabled])')
        if (!items?.length) return
        const first = items[0], last = items[items.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    const wide = window.matchMedia('(min-width: 901px)')
    const onResize = () => { if (wide.matches) setMenuOpen(false) }
    window.addEventListener('keydown', onKey)
    wide.addEventListener('change', onResize)
    return () => { window.removeEventListener('keydown', onKey); wide.removeEventListener('change', onResize) }
  }, [menuOpen])
  const links = [
    { to: '/', label: 'Dashboard', icon: 'dashboard' },
    { to: '/mappa', label: 'Mappa', icon: 'map' },
    { to: '/sopralluogo', label: 'Sopralluogo', icon: 'map' },
    { to: '/inventario', label: 'Inventario', icon: 'inventory' },
    { to: '/edizioni', label: 'Edizioni', icon: 'editions' },
    { to: '/checklist', label: 'Checklist', icon: 'tasks' },
    { to: '/poi', label: 'Punti di interesse', icon: 'poi' },
    ...(role === 'admin' || role === 'organizer' ? [
      { to: '/esportazioni', label: 'Esportazioni', icon: 'exports' },
      { to: '/storico', label: 'Storico', icon: 'history' },
    ] : []),
    { to: '/notifiche', label: 'Notifiche', icon: 'bell' },
    { to: '/impostazioni', label: 'Impostazioni', icon: 'settings' },
    ...(role === 'admin' ? [{ to: '/utenti', label: 'Utenti e permessi', icon: 'users' }] : []),
  ]
  const currentLabel = links.find(l => l.to === pathname)?.label ?? 'StregaControl'
  function closeMenu() { setMenuOpen(false); menuButton.current?.focus() }
  return <div className="app-shell">
    {menuOpen && <button className="nav-backdrop" aria-label="Chiudi navigazione" onClick={closeMenu} />}
    <aside ref={sidebar} className={'app-sidebar' + (menuOpen ? ' is-open' : '')} aria-label="Menu principale">
      <button ref={closeButton} className="close-nav" onClick={closeMenu}>Chiudi menu</button>
      <div className="brand"><BrandMark />
        <div><strong>StregaControl</strong><small>Notte delle Streghe</small></div></div>
      <nav aria-label="Navigazione principale" className="app-nav">
        {links.map(l => <NavLink key={l.to} to={l.to} end={l.to === '/'}
          onClick={() => setMenuOpen(false)}
          className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
          <NavIcon name={l.icon} />{l.label}
        </NavLink>)}
      </nav>
      <div className="sidebar-profile">
        <span className="profile-mark">{(names[session?.user.id ?? ''] ?? '?').slice(0, 1).toUpperCase()}</span>
        <div className="min-w-0 flex-1"><strong>{names[session?.user.id ?? ''] ?? 'Il tuo profilo'}</strong><small>{role}</small></div>
        <button onClick={signOut} className="quiet-button">Esci</button>
      </div>
    </aside>
    <div className="app-main">
      <header className="app-topbar">
        <div className="topbar-context">
          <button ref={menuButton} className="menu-toggle" onClick={() => setMenuOpen(true)}
            aria-label="Apri navigazione" aria-expanded={menuOpen}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
          <span className="topbar-title">{currentLabel}</span>
        </div>
        {edition && <label className="edition-select">Edizione
          <select value={edition.id} onChange={e => selectEdition(e.target.value)}>
            {editions.map(e => <option key={e.id} value={e.id}>{e.name} {e.year}</option>)}
          </select>
        </label>}
      </header>
      {needsNickname && pathname !== '/impostazioni' && <div className="nickname-banner" role="status">
        Imposta un nickname per farti riconoscere dagli altri membri. <NavLink to="/impostazioni">Imposta nickname</NavLink>
      </div>}
      <div className="app-content">{children}</div>
    </div>
  </div>
}
export default function AppShell({ children }: { children: ReactNode }) {
  return <EditionProvider><ShellContent>{children}</ShellContent></EditionProvider>
}
