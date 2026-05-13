import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import LoginPage from './components/LoginPage'
import ContentBrowser from './pages/ContentBrowser'
import ScoresDashboard from './pages/ScoresDashboard'
import Settings from './pages/Settings'

function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<ContentBrowser />} />
          <Route path="/scores" element={<ScoresDashboard />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
      </Route>
    </Routes>
  )
}

export default App
