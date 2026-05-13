import { NavLink, Outlet } from 'react-router-dom'
import DisclaimerBanner from './DisclaimerBanner'

function Layout() {
  const linkClasses = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-2 rounded-md text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-700 text-white'
        : 'text-indigo-100 hover:bg-indigo-500 hover:text-white'
    }`

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <nav className="bg-indigo-600 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-8">
              <h1 className="text-white text-lg font-bold tracking-tight">
                German Speaking Trainer
              </h1>
              <div className="flex items-center gap-1">
                <NavLink to="/" className={linkClasses} end>
                  Content
                </NavLink>
                <NavLink to="/scores" className={linkClasses}>
                  Scores
                </NavLink>
                <NavLink to="/settings" className={linkClasses}>
                  Settings
                </NavLink>
              </div>
            </div>
          </div>
        </div>
      </nav>

      <DisclaimerBanner />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Outlet />
      </main>
    </div>
  )
}

export default Layout
