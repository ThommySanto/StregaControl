import { useEffect, useState } from 'react'
import { supabase } from '@/db/supabaseClient'
import { useAuth } from './AuthContext'

export function useMemberNames() {
  const { session } = useAuth()
  const [names, setNames] = useState<Record<string, string>>({})
  useEffect(() => {
    let active = true
    async function load() {
      if (!session) return
      const { data, error } = await supabase.rpc('member_display_names')
      if (active && !error) setNames(Object.fromEntries(
        ((data ?? []) as { user_id: string; nickname: string | null }[])
          .filter(row => row.nickname).map(row => [row.user_id, row.nickname!])
      ))
    }
    void load()
    window.addEventListener('strega:nickname-updated', load)
    return () => { active = false; window.removeEventListener('strega:nickname-updated', load) }
  }, [session])
  return names
}
