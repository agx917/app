import '@/App.css';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from '@/components/ui/sonner';
import UploadPage from '@/pages/UploadPage';
import Overview from '@/pages/Overview';
import DistributorDetail from '@/pages/DistributorDetail';
import { createContext, useContext, useState, useEffect } from 'react';

export const ThemeContext = createContext({ dark: false, toggle: () => {} });
export const useTheme = () => useContext(ThemeContext);

function App() {
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem('fmcg-theme') === 'dark'; } catch { return false; }
  });

  useEffect(() => {
    if (dark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try { localStorage.setItem('fmcg-theme', dark ? 'dark' : 'light'); } catch {}
  }, [dark]);

  return (
    <ThemeContext.Provider value={{ dark, toggle: () => setDark(d => !d) }}>
      <div className="App">
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<UploadPage />} />
            <Route path="/dashboard/:sessionId" element={<Overview />} />
            <Route path="/dashboard/:sessionId/d/:distName" element={<DistributorDetail />} />
          </Routes>
        </BrowserRouter>
        <Toaster position="top-right" richColors />
      </div>
    </ThemeContext.Provider>
  );
}

export default App;
