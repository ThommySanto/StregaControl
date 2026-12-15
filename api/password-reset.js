import { generateTemporaryPassword } from '../server/temporary-password.js'
import { createClient } from '@supabase/supabase-js'

// The service key stays on the server. No passwords or tokens are logged.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Metodo non consentito.' })
  }
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key || !secret) return res.status(503).json({ error: 'Servizio non configurato.' })
  const bearer = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization || '')
  if (!bearer) return res.status(401).json({ error: 'Accesso richiesto.' })
  const body = req.body || {}
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (body.action !== 'request' && body.action !== 'complete') return res.status(400).json({ error: 'Richiesta non valida.' })
  const options = { auth: { persistSession: false, autoRefreshToken: false } }
  try {
    const caller = createClient(url, key, {
      ...options, global: { headers: { Authorization: 'Bearer ' + bearer[1] } },
    })
    const { data: identity, error: identityError } = await caller.auth.getUser(bearer[1])
    if (identityError || !identity.user) return res.status(401).json({ error: 'Sessione non valida.' })
    const admin = createClient(url, secret, options)
    if (body.action === 'request') {
      if (typeof body.target !== 'string' || !uuid.test(body.target) || body.target === identity.user.id) {
        return res.status(400).json({ error: 'Seleziona un altro membro attivo.' })
      }
      const { data: role, error: roleError } = await caller.rpc('current_member_role')
      if (roleError || role !== 'admin') return res.status(403).json({ error: 'Accesso negato.' })
      const { data: generation, error: beginError } = await admin.rpc('password_reset_begin', {
        p_actor: identity.user.id, p_target: body.target,
      })
      if (beginError || !generation) return res.status(409).json({ error: 'Ripristino non disponibile. Riprova tra due minuti.' })
      const temporary = generateTemporaryPassword()
      const { error: updateError } = await admin.auth.admin.updateUserById(body.target, { password: temporary })
      if (updateError) return res.status(503).json({ error: 'Ripristino incompleto. Ripeti la procedura tra due minuti.' })
      const { data: ready, error: readyError } = await admin.rpc('password_reset_ready', {
        p_target: body.target, p_generation: generation,
      })
      if (readyError || !ready) return res.status(503).json({ error: 'Ripristino incompleto. Ripeti la procedura tra due minuti.' })
      return res.status(200).json({ temporary })
    }
    if (typeof body.password !== 'string' || body.password.length < 12 || body.password.length > 128) {
      return res.status(400).json({ error: 'Usa una password da 12 a 128 caratteri.' })
    }
    // getUser above verifies the bearer token before its session ID is read.
    let claims
    try { claims = JSON.parse(Buffer.from(bearer[1].split('.')[1], 'base64url').toString('utf8')) } catch {
      return res.status(401).json({ error: 'Sessione non valida.' })
    }
    if (typeof claims.session_id !== 'string' || !uuid.test(claims.session_id) || claims.sub !== identity.user.id) {
      return res.status(401).json({ error: 'Sessione non valida.' })
    }
    const { data: generation, error: claimError } = await admin.rpc('password_reset_claim', {
      p_target: identity.user.id, p_session: claims.session_id,
    })
    if (claimError || !generation) return res.status(403).json({ error: 'Ripristino scaduto o sessione non valida.' })
    const { error: updateError } = await admin.auth.admin.updateUserById(identity.user.id, { password: body.password })
    if (updateError) return res.status(503).json({ error: 'Cambio non riuscito. Contatta un amministratore se il problema persiste.' })
    const { data: finished, error: finishError } = await admin.rpc('password_reset_finish', {
      p_target: identity.user.id, p_generation: generation,
    })
    if (finishError || !finished) return res.status(503).json({ error: 'Cambio incompleto. Contatta un amministratore.' })
    return res.status(200).json({ ok: true })
  } catch {
    return res.status(503).json({ error: 'Servizio temporaneamente non disponibile.' })
  }
}
