import { useNavigate, useParams } from 'react-router-dom';
import { FileSpreadsheet, Upload, RefreshCw, Home } from 'lucide-react';

export default function NavBar({ sessionId, onRefresh, dateRange }) {
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-gray-200" data-testid="navbar">
      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
        {/* Logo */}
        <button
          data-testid="nav-logo"
          onClick={() => navigate(sessionId ? `/dashboard/${sessionId}` : '/')}
          className="flex items-center gap-2.5 hover:opacity-80 transition-opacity"
        >
          <div className="w-7 h-7 bg-blue-700 rounded-md flex items-center justify-center">
            <FileSpreadsheet size={14} className="text-white" strokeWidth={1.5} />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-base font-black text-gray-900" style={{ fontFamily: 'Chivo, sans-serif' }}>
              FMCG Intelligence
            </span>
            <span className="text-xs text-gray-400 font-mono hidden sm:block">Dashboard</span>
          </div>
        </button>

        {/* Right actions */}
        <div className="flex items-center gap-2">
          {dateRange && (
            <span className="hidden sm:flex text-xs text-gray-400 font-mono bg-gray-50 border border-gray-200 px-2.5 py-1 rounded-md">
              {dateRange.min} → {dateRange.max}
            </span>
          )}
          {onRefresh && (
            <button
              data-testid="nav-refresh"
              onClick={onRefresh}
              className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 px-3 py-1.5 rounded-md hover:bg-gray-100 transition-colors"
            >
              <RefreshCw size={13} strokeWidth={1.5} />
              <span className="hidden sm:block">Refresh</span>
            </button>
          )}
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
