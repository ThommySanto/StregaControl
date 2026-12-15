import { createContext, useContext, type ReactNode } from 'react'

type Role = 'admin' | 'organizer' | 'collaborator' | 'viewer'
const Context = createContext<Role>('admin')
export function FixtureAuth({ role, children }: { role: Role; children: ReactNode }) {
  return <Context.Provider value={role}>{children}</Context.Provider>
}
const session = { user: { id: 'fixture-user' } }
export function useAuth() {
  return { role: useContext(Context), session }
}
