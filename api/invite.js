import { createClient } from '@supabase/supabase-js'

const roles = new Set(['admin', 'organizer', 'collaborator', 'viewer'])

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Metodo non consentito.' })
  }
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const publicKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY
  const appUrl = process.env.APP_URL
  if (!url || !publicKey || !secret || !appUrl) {
    return res.status(503).json({ error: 'Inviti non configurati.' })
  }
  let redirect
  try {
    const origin = new URL(appUrl)
    if (origin.protocol !== 'https:' || origin.username || origin.password) throw new Error()
    redirect = new URL('/reset-password', origin.origin).href
  } catch {
    return res.status(503).json({ error: 'Configurazione inviti non valida.' })
  }
  const match = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization || '')
  if (!match) return res.status(401).json({ error: 'Accesso richiesto.' })
  const { email, role } = req.body || {}
  if (typeof email !== 'string' || email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || !roles.has(role)) {
    return res.status(400).json({ error: 'Dati non validi.' })
  }
  try {
    const options = { auth: { persistSession: false, autoRefreshToken: false } }
    const caller = createClient(url, publicKey, {
      ...options, global: { headers: { Authorization: 'Bearer ' + match[1] } },
    })
    const { data: userData, error: userError } = await caller.auth.getUser(match[1])
    if (userError || !userData.user) return res.status(401).json({ error: 'Sessione non valida.' })
    const { data: currentRole, error: roleError } = await caller.rpc('current_member_role')
    if (roleError || currentRole !== 'admin') return res.status(403).json({ error: 'Accesso negato.' })
    const admin = createClient(url, secret, options)
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email.trim(), { redirectTo: redirect })
    if (error || !data.user) {
      return res.status(400).json({ error: 'Invito non inviato. Per un account esistente usa Aggiungi account.' })
    }
    const { error: recordError } = await caller.rpc('admin_record_invite', { target: data.user.id, new_role: role })
    if (recordError) {
      return res.status(409).json({ error: 'Email inviata, registrazione invito non riuscita. Verifica prima di riprovare.' })
    }
    return res.status(200).json({ ok: true })
  } catch {
    return res.status(503).json({ error: 'Servizio inviti non disponibile.' })
  }
}
