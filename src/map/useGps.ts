import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/db/supabaseClient'
import { calibrate, MAX_CHECK_ERROR, toMapPosition, type ControlPoint } from './georeference'

export function useGps(enabled: boolean, editionId: string) {
  const [points, setPoints] = useState<ControlPoint[]>([])
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(false)
  const [position, setPosition] = useState<{ lat: number; lon: number; accuracy: number; time: number } | null>(null)
  const [message, setMessage] = useState('')
  const watch = useRef<number | null>(null)
  const calibration = calibrate(points)
  const ready = Boolean(calibration && calibration.checkError <= MAX_CHECK_ERROR)

  function stop() {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current)
    watch.current = null
    setActive(false); setPosition(null); setMessage('')
  }

  useEffect(() => {
    let cancelled = false
    if (enabled) {
      setLoading(true)
      supabase.from('map_calibrations').select('points').eq('edition_id', editionId).maybeSingle()
        .then(({ data, error }) => {
          if (cancelled) return
          setPoints(!error && Array.isArray(data?.points) ? data.points as ControlPoint[] : [])
          if (error) setMessage('Calibrazione non disponibile.')
          setLoading(false)
        })
    }
    return () => {
      cancelled = true
      if (watch.current !== null) navigator.geolocation.clearWatch(watch.current)
      watch.current = null
    }
  }, [enabled, editionId])

  useEffect(() => {
    if (!active) return
    const visibility = () => {
      if (document.hidden) {
        if (watch.current !== null) navigator.geolocation.clearWatch(watch.current)
        watch.current = null
        setActive(false); setPosition(null); setMessage('Posizione disattivata quando la pagina è stata nascosta.')
      }
    }
    document.addEventListener('visibilitychange', visibility)
    return () => document.removeEventListener('visibilitychange', visibility)
  }, [active])

  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(() => {
      setPosition(p => {
        if (p && Date.now() - p.time > 30000) return null
        return p
      })
    }, 5000)
    return () => window.clearInterval(timer)
  }, [active])

  function start() {
    if (!ready) { setMessage('La mappa deve essere calibrata da un amministratore.'); return }
    if (!navigator.geolocation || !window.isSecureContext) { setMessage('Geolocalizzazione non disponibile su questo dispositivo.'); return }
    if (watch.current !== null) return
    setActive(true); setMessage('Ricerca della posizione…')
    watch.current = navigator.geolocation.watchPosition(p => {
      if (Date.now() - p.timestamp > 30000 || !Number.isFinite(p.coords.accuracy)) {
        setPosition(null); setMessage('Posizione non aggiornata.'); return
      }
      setPosition({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy, time: p.timestamp })
      setMessage('')
    }, err => {
      setPosition(null)
      setMessage(err.code === 1 ? 'Permesso di posizione negato.' : err.code === 3 ? 'Tempo di attesa della posizione scaduto.' : 'Posizione non disponibile.')
      if (err.code === 1) {
        if (watch.current !== null) navigator.geolocation.clearWatch(watch.current)
        watch.current = null; setActive(false)
      }
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 })
  }
  const mapped = ready && calibration && position ? toMapPosition(calibration, position.lat, position.lon) : null
  return { points, setPoints, loading, active, position, message, ready, calibration, mapped, start, stop }
}
