import { NavLink, Outlet } from 'react-router-dom'
import { useEffect } from 'react'
import DisclaimerBanner from './DisclaimerBanner'
import Onboarding from './Onboarding'
import StreakBanner from './StreakBanner'

function Layout() {
  useEffect(() => {
    const saved = localStorage.getItem('dark_mode');
    const isDark = saved !== null ? saved === 'true' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.classList.toggle('dark', isDark);
  }, []);

  const linkClasses = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-2 rounded-md text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-700 text-white'
        : 'text-indigo-100 hover:bg-indigo-500 hover:text-white'
    }`

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-gray-900">
      <Onboarding />
      <nav className="bg-indigo-600 dark:bg-indigo-900 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-8">
              <h1 className="text-white text-lg font-bold tracking-tight">
                German Speaking Trainer
              </h1>
              <div className="flex items-center gap-1 overflow-x-auto whitespace-nowrap pb-1 -mb-1">
                <NavLink to="/" className={linkClasses} end>
                  Content
                </NavLink>
                <NavLink to="/scores" className={linkClasses}>
                  Scores
                </NavLink>
                <NavLink to="/vocabulary" className={linkClasses}>
                  Vocabulary
                </NavLink>
                <NavLink to="/grammar" className={linkClasses}>
                  Grammar
                </NavLink>
                <NavLink to="/conversations" className={linkClasses}>
                  Conversations
                </NavLink>
                <NavLink to="/exams" className={linkClasses}>
                  Exams
                </NavLink>
                <NavLink to="/writing" className={linkClasses}>
                  Writing
                </NavLink>
                <NavLink to="/settings" className={linkClasses}>
                  Settings
                </NavLink>
                <NavLink to="/profile" className={linkClasses}>
                  Profile
                </NavLink>
              </div>
            </div>
          </div>
        </div>
      </nav>

      <DisclaimerBanner />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <StreakBanner />
        <Outlet />
      </main>
    </div>
  )
}

export default Layout
