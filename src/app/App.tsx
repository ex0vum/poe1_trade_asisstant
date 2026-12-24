import { BrowserRouter, Route, Routes } from 'react-router'
import { Layout } from './Layout'
import { CurrenciesPage } from '../pages/CurrenciesPage'
import { SessionPage } from '../pages/SessionPage'
import { SessionsPage } from '../pages/SessionsPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<SessionsPage />} />
        <Route path="sessions/:sessionId" element={<SessionPage />} />
        <Route path="currencies" element={<CurrenciesPage />} />
      </Route>
    </Routes>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}
