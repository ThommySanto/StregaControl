import SettingsPage from '@/organization/SettingsPage'
import EditionsPage from '@/editions/EditionsPage'
import InventoryPage from '@/inventory/InventoryPage'
import TasksPage from '@/organization/TasksPage'
import PoiPage from '@/organization/PoiPage'
import HistoryPage from '@/organization/HistoryPage'
import NotificationsPage from '@/organization/NotificationsPage'
import ExportsPage from '@/exports/ExportsPage'
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom'
import { AuthProvider } from '@/auth/AuthContext'
import ProtectedRoute from '@/auth/ProtectedRoute'
import GuestRoute from '@/auth/GuestRoute'
import MembersPage from '@/admin/MembersPage'
import LoginPage from '@/auth/LoginPage'
import ResetPasswordPage from '@/auth/ResetPasswordPage'
import RequiredPasswordPage from '@/auth/RequiredPasswordPage'
import DashboardPage from '@/editions/DashboardPage'
import MapPage from '@/map/MapPage'
import AppShell from '@/layout/AppShell'
import ConfigErrorScreen from '@/ui/ConfigErrorScreen'
import { isSupabaseConfigured } from '@/db/supabaseClient'

export default function App() {
  if (!isSupabaseConfigured) return <ConfigErrorScreen />
  return <AuthProvider><BrowserRouter><Routes>
    <Route path="/reset-password" element={<ResetPasswordPage />} />
    <Route path="/cambio-password" element={<RequiredPasswordPage />} />
    <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
    <Route element={<ProtectedRoute><AppShell><Outlet /></AppShell></ProtectedRoute>}>
      <Route index element={<DashboardPage />} />
      <Route path="/mappa" element={<MapPage />} />
      <Route path="/sopralluogo" element={<MapPage survey />} />
      <Route path="/inventario" element={<InventoryPage />} />
      <Route path="/edizioni" element={<EditionsPage />} />
      <Route path="/checklist" element={<TasksPage />} />
      <Route path="/poi" element={<PoiPage />} />
      <Route path="/storico" element={<HistoryPage />} />
      <Route path="/esportazioni" element={<ExportsPage />} />
      <Route path="/impostazioni" element={<SettingsPage />} />
      <Route path="/notifiche" element={<NotificationsPage />} />
      <Route path="/utenti" element={<MembersPage />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></BrowserRouter></AuthProvider>
}
