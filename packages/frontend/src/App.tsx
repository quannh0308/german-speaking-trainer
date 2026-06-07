import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import LoginPage from './components/LoginPage'
import ContentBrowser from './pages/ContentBrowser'
import SpeakingPlayer from './pages/SpeakingPlayer'
import ExerciseView from './pages/ExerciseView'
import ScoresDashboard from './pages/ScoresDashboard'
import Settings from './pages/Settings'
import VocabularyPage from './pages/VocabularyPage'

function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<ContentBrowser />} />
          <Route path="/player/:id" element={<SpeakingPlayer />} />
          <Route path="/exercises/:id" element={<ExerciseView />} />
          <Route path="/scores" element={<ScoresDashboard />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/vocabulary" element={<VocabularyPage />} />
        </Route>
      </Route>
    </Routes>
  )
}

export default App
