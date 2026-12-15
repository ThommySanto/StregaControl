import { useEdition } from '@/editions/EditionContext'
import { useAuth } from '@/auth/AuthContext'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@/db/supabaseClient'
import type { Zone, Poi } from '@/types'
import { useElements } from '@/elements/useElements'
import MapView from './MapView'

export default function MapPage({ survey = false }: { survey?: boolean }) {
  const { edition, loading: editionsLoading, error: editionsError } = useEdition()
  const { role } = useAuth()
  const canEdit = role === 'admin' || role === 'organizer' || role === 'collaborator'
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [zones, setZones] = useState<Zone[]>([])
  const [poi, setPoi] = useState<Poi[]>([])
  const [svgData, setSvgData] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setError(null)

      if (!edition) {
        setLoading(false)
        return
      }
      const active = edition
      const [baseMapRes, zonesRes, poiRes] = await Promise.all([
        supabase.from('base_maps').select('*').eq('id', active.base_map_id).single(),
        supabase.from('zones').select('*').eq('edition_id', active.id).order('name'),
        supabase.from('poi').select('*').eq('edition_id', active.id),
      ])

      if (cancelled) return

      if (baseMapRes.error || !baseMapRes.data || zonesRes.error || poiRes.error) {
        setError('Impossibile caricare la base cartografica.')
        setLoading(false)
        return
      }

      setPoi((poiRes.data ?? []) as Poi[])
      setZones((zonesRes.data as Zone[]) ?? [])
      setSvgData(baseMapRes.data.svg_data as string)
      setLoading(false)
    }

    load()
    return () => {
      cancelled = true
    }
  }, [edition])

  // Gli elementi (§12-16) si caricano solo quando conosciamo l'edizione
  // attiva; useElements gestisce da sola il caso editionId === null.
  const elementsApi = useElements(edition?.id ?? null)

  if (loading || editionsLoading) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-gray-400">
        Caricamento mappa…
      </div>
    )
  }

  if (editionsError || error || !svgData || !edition) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-sm text-red-600">{editionsError ? 'Impossibile caricare le edizioni.' : error ?? 'Nessuna edizione disponibile.'}</p>
        <Link to="/" className="text-sm text-gray-500 underline">
          Torna alla dashboard
        </Link>
      </div>
    )
  }

  if (elementsApi.loadError) return <p role="alert" className="p-4">{elementsApi.loadError}</p>
  if (survey && elementsApi.loading) return <p role="status" className="p-4">Caricamento materiali del sopralluogo.</p>

  return (
    <MapView
      key={edition.id}
      baseMapId={edition.base_map_id}
      poi={poi}
      svgData={svgData}
      zones={zones}
      editionLabel={`${edition.name} ${edition.year}`}
      editionId={edition.id}
      gpsEnabled={!survey && edition.gps_enabled === true}
      elementsApi={elementsApi}
      canEdit={canEdit}
      survey={survey}
    />
  )
}
