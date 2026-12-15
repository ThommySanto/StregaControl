import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import assert from 'node:assert/strict'

// Synthetic API and browser session, available only on the CI runner.
if (process.env.GITHUB_ACTIONS !== 'true' || !process.env.RUNNER_TEMP) throw new Error('CI only')
const user = '11111111-1111-4111-8111-111111111111'
const edition = '22222222-2222-4222-8222-222222222222'
const map = '9de2afd3-84d7-4ffd-83fb-f172b584a4d0'
const tables = {
  editions: [{ id: edition, name: 'Edizione test', year: 2026, base_map_id: map }],
  base_maps: [{ id: map, svg_data: '<svg viewBox="0 0 1600 900"><rect width="1600" height="900" fill="#eee"/></svg>' }],
  zones: [{ id: 'zone', edition_id: edition, name: 'Roccolo', center_x: .8, center_y: .3, zoom_level: 3 }],
  elements: [], poi: [], tasks: [], change_log: [], notifications: [], edition_baselines: [], element_comments: [],
}
const rpc = { password_reset_status: 'normal', current_member_role: 'admin', my_nickname: null, member_display_names: [],
  admin_list_members: [], admin_member_history: [], organizational_members: [] }
const api = createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] || 'authorization,apikey,content-type')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS')
  if (req.method === 'OPTIONS') { res.end(); return }
  const path = new URL(req.url, 'http://localhost').pathname
  const name = path.split('/').at(-1)
  let data = path.includes('/rpc/') ? rpc[name] ?? null : tables[name] ?? []
  if (req.headers.accept?.includes('vnd.pgrst.object') && Array.isArray(data)) data = data[0] ?? null
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(data))
})
await new Promise(resolve => api.listen(54329, '127.0.0.1', resolve))
const vite = spawn('npm', ['run', 'dev', '--', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], {
  env: { ...process.env, VITE_SUPABASE_URL: 'http://127.0.0.1:54329', VITE_SUPABASE_ANON_KEY: 'test-key' },
  stdio: 'ignore',
})
const chrome = spawn('google-chrome', ['--headless', '--no-sandbox', '--disable-dev-shm-usage',
  '--remote-debugging-port=9222', '--user-data-dir=' + process.env.RUNNER_TEMP + '/strega-chrome', 'about:blank'],
  { stdio: 'ignore' })
let socket
async function until(fn, label, timeout = 25000) {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    try { const result = await fn(); if (result) return result } catch { /* wait for readiness */ }
    await sleep(150)
  }
  throw new Error('Timed out: ' + label)
}
try {
  await until(() => fetch('http://127.0.0.1:4173').then(r => r.ok), 'Vite')
  const tabs = await until(() => fetch('http://127.0.0.1:9222/json/list').then(r => r.json()), 'Chrome')
  socket = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  let seq = 0
  const pending = new Map(), errors = []
  socket.onmessage = event => {
    const msg = JSON.parse(event.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id); pending.delete(msg.id)
      if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result)
    }
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text)
  }
  function send(method, params = {}) {
    const request = ++seq
    return new Promise((resolve, reject) => {
      pending.set(request, { resolve, reject })
      socket.send(JSON.stringify({ id: request, method, params }))
    })
  }
  async function evaluate(expression) {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text)
    return r.result.value
  }
  await send('Page.enable'); await send('Runtime.enable')
  const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
    Buffer.from(JSON.stringify({ sub: user, role: 'authenticated', exp: 4102444800 })).toString('base64url') + '.test'
  const session = { access_token: token, refresh_token: 'test', token_type: 'bearer', expires_at: 4102444800,
    expires_in: 3600, user: { id: user, email: 'test@example.invalid', aud: 'authenticated' } }
  await send('Page.addScriptToEvaluateOnNewDocument', { source:
    'localStorage.setItem("sb-127-auth-token",' + JSON.stringify(JSON.stringify(session)) + ')' })
  for (const width of [375, 768, 1024, 1440, 1920]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false })
    for (const [path, title] of [
      ['/', 'Dashboard'], ['/mappa', 'Mappa'], ['/inventario', 'Inventario'], ['/edizioni', 'Edizioni'],
      ['/checklist', 'Checklist'], ['/poi', 'Punti di interesse'], ['/esportazioni', 'Esportazioni'],
      ['/storico', 'Storico'], ['/impostazioni', 'Impostazioni'], ['/utenti', 'Utenti e permessi'],
    ]) {
      await send('Page.navigate', { url: 'http://127.0.0.1:4173' + path })
      await until(() => evaluate('location.pathname === ' + JSON.stringify(path) +
        ' && !!document.querySelector(".app-shell") && document.body.innerText.includes(' + JSON.stringify(title) + ')'),
        path + ' at ' + width)
      const layout = await evaluate('({scroll:document.documentElement.scrollWidth,width:innerWidth,text:document.body.innerText})')
      assert.ok(layout.scroll <= layout.width + 1, 'Horizontal overflow: ' + path + ' at ' + width)
      assert.ok(!layout.text.includes('Accesso non autorizzato'), 'Access denied: ' + path)
      if (path === '/mappa') await until(() => evaluate('!!document.querySelector(".map-screen svg")'), 'map SVG')
      if (path === '/poi') {
        await until(() => evaluate('Array.from(document.querySelectorAll("button")).some(b => b.textContent.trim() === "Aggiungi")'), 'POI button')
        await evaluate('Array.from(document.querySelectorAll("button")).find(b => b.textContent.trim() === "Aggiungi").click()')
        await until(() => evaluate('!!document.querySelector(".position-picker-map svg")'), 'POI map picker')
      }
      console.log('Checked', width, path)
    }
  }
  assert.deepEqual(errors, [], 'Browser runtime exceptions')
} finally {
  socket?.close(); chrome.kill(); vite.kill(); api.close()
}
