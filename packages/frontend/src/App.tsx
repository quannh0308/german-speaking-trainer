import { useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import { seedVocabularyBank } from './hooks/useVocabularySeed';
import { syncAllUserState } from './services/user-state-sync';
import { cleanupVocabulary } from './hooks/useVocabCleanup'
import { migrateScores } from './hooks/useScoreMigration'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import LoginPage from './components/LoginPage'
import ContentBrowser from './pages/ContentBrowser'
import SpeakingPlayer from './pages/SpeakingPlayer'
import SeriesPage from './pages/SeriesPage'
import ExerciseView from './pages/ExerciseView'
import ScoresDashboard from './pages/ScoresDashboard'
import Settings from './pages/Settings'
import VocabularyPage from './pages/VocabularyPage'
import ReviewSession from './pages/ReviewSession'
import GrammarPage from './pages/GrammarPage'
import DrillSession from './pages/DrillSession'
import JourneyPage from './pages/JourneyPage'
import ProfilePage from './pages/ProfilePage'
import ConversationsPage from './pages/ConversationsPage'
import DialogPlayer from './pages/DialogPlayer'
import ConversationPractice from './pages/ConversationPractice'
import ExamsPage from './pages/ExamsPage'
import ExamSession from './pages/ExamSession'
import WritingPage from './pages/WritingPage'
import WritingExercise from './pages/WritingExercise'

function App() {
  useEffect(() => { migrateScores(); seedVocabularyBank(); cleanupVocabulary(); syncAllUserState(); }, [])

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<ContentBrowser />} />
          <Route path="/player/:id" element={<SpeakingPlayer />} />
          <Route path="/series/:id" element={<SeriesPage />} />
          <Route path="/exercises/:id" element={<ExerciseView />} />
          <Route path="/scores" element={<ScoresDashboard />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/vocabulary" element={<VocabularyPage />} />
          <Route path="/review" element={<ReviewSession />} />
          <Route path="/grammar" element={<GrammarPage />} />
          <Route path="/grammar/:drillId" element={<DrillSession />} />
          <Route path="/journey" element={<JourneyPage />} />
          <Route path="/conversations" element={<ConversationsPage />} />
          <Route path="/conversations/:dialogId" element={<DialogPlayer />} />
          <Route path="/conversations/:dialogId/practice" element={<ConversationPractice />} />
          <Route path="/writing" element={<WritingPage />} />
          <Route path="/writing/:type" element={<WritingExercise />} />
          <Route path="/exams" element={<ExamsPage />} />
          <Route path="/exams/:examId" element={<ExamSession />} />
          <Route path="/profile" element={<ProfilePage />} />
        </Route>
      </Route>
    </Routes>
  )
}

export default App
