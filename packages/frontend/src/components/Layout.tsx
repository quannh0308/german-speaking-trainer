import { NavLink, Outlet } from 'react-router-dom'
import { useState } from 'react'
import DisclaimerBanner from './DisclaimerBanner'
import Onboarding from './Onboarding'
import StreakBanner from './StreakBanner'

function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);

  const linkClasses = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-2 rounded-md text-sm font-medium transition-colors ${
      isActive
        ? 'bg-accent text-accent-fg'
        : 'text-nav-fg/80 hover:bg-white/10 hover:text-nav-fg'
    }`

  return (
    <div className="min-h-screen flex flex-col bg-bg">
      <Onboarding />
      <nav className="bg-nav-bg shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14">
            <h1 className="text-nav-fg text-lg font-bold tracking-tight">
              <NavLink to="/" end onClick={() => setMenuOpen(false)} className="flex items-center gap-2 hover:opacity-90" aria-label="German Trainer, go to Content">
                <img src="/logo.svg" alt="" className="h-8 w-8" />
                German Trainer
              </NavLink>
            </h1>
            {/* Desktop nav */}
            <div className="hidden md:flex items-center gap-1">
              <NavLink to="/" className={linkClasses} end>Content</NavLink>
              <NavLink to="/scores" className={linkClasses}>Scores</NavLink>
              <NavLink to="/vocabulary" className={linkClasses}>Vocabulary</NavLink>
              <NavLink to="/grammar" className={linkClasses}>Grammar</NavLink>
              <NavLink to="/conversations" className={linkClasses}>Conversations</NavLink>
              <NavLink to="/exams" className={linkClasses}>Exams</NavLink>
              <NavLink to="/writing" className={linkClasses}>Writing</NavLink>
              <NavLink to="/settings" className={linkClasses}>Settings</NavLink>
              <NavLink to="/profile" className={linkClasses}>Profile</NavLink>
            </div>
            {/* Mobile hamburger */}
            <button onClick={() => setMenuOpen(!menuOpen)} className="md:hidden text-nav-fg text-2xl p-2">
              {menuOpen ? '✕' : '☰'}
            </button>
          </div>
          {/* Mobile dropdown */}
          {menuOpen && (
            <div className="md:hidden flex flex-col gap-1 pb-3">
              <NavLink to="/" className={linkClasses} end onClick={() => setMenuOpen(false)}>📚 Content</NavLink>
              <NavLink to="/scores" className={linkClasses} onClick={() => setMenuOpen(false)}>📊 Scores</NavLink>
              <NavLink to="/vocabulary" className={linkClasses} onClick={() => setMenuOpen(false)}>📝 Vocabulary</NavLink>
              <NavLink to="/grammar" className={linkClasses} onClick={() => setMenuOpen(false)}>🔤 Grammar</NavLink>
              <NavLink to="/conversations" className={linkClasses} onClick={() => setMenuOpen(false)}>💬 Conversations</NavLink>
              <NavLink to="/exams" className={linkClasses} onClick={() => setMenuOpen(false)}>📋 Exams</NavLink>
              <NavLink to="/writing" className={linkClasses} onClick={() => setMenuOpen(false)}>✍️ Writing</NavLink>
              <NavLink to="/settings" className={linkClasses} onClick={() => setMenuOpen(false)}>⚙️ Settings</NavLink>
              <NavLink to="/profile" className={linkClasses} onClick={() => setMenuOpen(false)}>👤 Profile</NavLink>
            </div>
          )}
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
