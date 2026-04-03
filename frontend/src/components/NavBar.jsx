import { useNavigate } from 'react-router-dom';
import { FileSpreadsheet, Upload, RefreshCw, Sun, Moon } from 'lucide-react';
import { useTheme } from '@/App';

export default function NavBar({ sessionId, onRefresh, dateRange }) {
  const navigate = useNavigate();
  const { dark, toggle } = useTheme();

  return (
    <header className="sticky top-0 z-50 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 shadow-sm" data-testid="navbar">
      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
        <button
          data-testid="nav-logo"
          onClick={() => navigate(sessionId ? `/dashboard/${sessionId}` : '/')}
          className="flex items-center gap-2.5 hover:opacity-80 transition-opacity"
        >
          <div className="w-7 h-7 bg-blue-700 rounded-md flex items-center justify-center">
            <FileSpreadsheet size={14} className="text-white" strokeWidth={1.5} />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-base font-black text-gray-900 dark:text-white" style={{ fontFamily: "'Times New Roman', Times, serif" }}>
              FMCG Intelligence
            </span>
            <span className="text-xs text-gray-400 dark:text-gray-500 font-mono hidden sm:block">Dashboard</span>
          </div>
        </button>

        <div className="flex items-center gap-2">
          {dateRange && (
            <span className="hidden sm:flex text-xs text-gray-400 dark:text-gray-500 font-mono bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-2.5 py-1 rounded-md">
              {dateRange.min} → {dateRange.max} · {dateRange.days}d
            </span>
          )}
          {onRefresh && (
            <button
              data-testid="nav-refresh"
              onClick={onRefresh}
              className="flex items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white px-3 py-1.5 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            >
              <RefreshCw size={13} strokeWidth={1.5} />
              <span className="hidden sm:block">Refresh</span>
            </button>
          )}
          <button
            data-testid="theme-toggle"
            onClick={toggle}
            title={dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-2 rounded-md text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            {dark ? <Sun size={15} strokeWidth={1.5} /> : <Moon size={15} strokeWidth={1.5} />}
          </button>
          <button
            data-testid="nav-new-upload"
            onClick={() => navigate('/')}
            className="flex items-center gap-1.5 text-sm bg-blue-700 text-white px-3 py-1.5 rounded-md hover:bg-blue-800 transition-colors"
          >
            <Upload size={13} strokeWidth={1.5} />
            New Upload
          </button>
        </div>
      </div>
    </header>
  );
}
