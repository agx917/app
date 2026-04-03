import { useNavigate } from 'react-router-dom';
import { FileSpreadsheet, Upload, RefreshCw, Sun, Moon } from 'lucide-react';
import { useTheme } from '@/App';

export default function NavBar({ sessionId, onRefresh, dateRange }) {
  const navigate = useNavigate();
  const { dark, toggle } = useTheme();

  return (
    <header
      className="glass-nav sticky top-0 z-50 transition-all duration-300"
      data-testid="navbar"
    >
      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
        {/* Logo */}
        <button
          data-testid="nav-logo"
          onClick={() => navigate(sessionId ? `/dashboard/${sessionId}` : '/')}
          className="flex items-center gap-2.5 hover:opacity-80 transition-opacity"
        >
          <div className="w-8 h-8 bg-blue-600 rounded-xl flex items-center justify-center shadow-md shadow-blue-600/30">
            <FileSpreadsheet size={15} className="text-white" strokeWidth={1.5} />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-base font-bold text-slate-900 dark:text-white font-serif tracking-tight">
              FMCG Intelligence
            </span>
            <span className="text-xs text-slate-400 dark:text-slate-500 font-mono hidden sm:block">
              Dashboard
            </span>
          </div>
        </button>

        {/* Right controls */}
        <div className="flex items-center gap-2">
          {dateRange && (
            <span className="hidden sm:flex text-xs text-slate-500 dark:text-slate-400 font-mono bg-white/50 dark:bg-white/5 border border-white/50 dark:border-white/10 backdrop-blur-sm px-2.5 py-1 rounded-lg">
              {dateRange.min} → {dateRange.max}
              <span className="ml-1.5 text-blue-600 dark:text-blue-400 font-semibold">{dateRange.days}d</span>
            </span>
          )}

          {onRefresh && (
            <button
              data-testid="nav-refresh"
              onClick={onRefresh}
              className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white px-3 py-1.5 rounded-xl hover:bg-white/40 dark:hover:bg-white/8 transition-all duration-200"
            >
              <RefreshCw size={13} strokeWidth={1.5} />
              <span className="hidden sm:block">Refresh</span>
            </button>
          )}

          <button
            data-testid="theme-toggle"
            onClick={toggle}
            title={dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/40 dark:hover:bg-white/8 transition-all duration-200"
          >
            {dark
              ? <Sun  size={15} strokeWidth={1.5} className="text-amber-400" />
              : <Moon size={15} strokeWidth={1.5} />
            }
          </button>

          <button
            data-testid="nav-new-upload"
            onClick={() => navigate('/')}
            className="flex items-center gap-1.5 text-sm bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 rounded-xl transition-all duration-200 shadow-md shadow-blue-600/25 font-semibold"
          >
            <Upload size={13} strokeWidth={1.5} />
            <span className="hidden sm:block">New Upload</span>
          </button>
        </div>
      </div>
    </header>
  );
}
