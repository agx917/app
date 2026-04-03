import '@/App.css';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from '@/components/ui/sonner';
import UploadPage from '@/pages/UploadPage';
import Overview from '@/pages/Overview';
import DistributorDetail from '@/pages/DistributorDetail';
import { createContext, useContext, useState, useEffect } from 'react';

export const ThemeContext = createContext({ dark: false, toggle: () => {} });
export const useTheme = () => useContext(ThemeContext);

const LIGHT_BG = "https://static.prod-images.emergentagent.com/jobs/c5330b0f-bd43-4bca-9c4a-6d8c580ebe45/images/db659cd0ee489bfa6dc2522e4c4c46bbb2096c9c6ae8ab2f92dea124d085b381.png";
const DARK_BG  = "https://static.prod-images.emergentagent.com/jobs/c5330b0f-bd43-4bca-9c4a-6d8c580ebe45/images/d70b2bd918cf9856eb6016a7853988e08b6fb0acf1daa694d971e5dccdc1ec64.png";

function App() {
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem('fmcg-theme') === 'dark'; } catch { return false; }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try { localStorage.setItem('fmcg-theme', dark ? 'dark' : 'light'); } catch {}
  }, [dark]);

  return (
    <ThemeContext.Provider value={{ dark, toggle: () => setDark(d => !d) }}>
      <div
        className="App min-h-screen transition-all duration-700"
        style={{
          backgroundImage: `url(${dark ? DARK_BG : LIGHT_BG})`,
          backgroundSize: 'cover',
          backgroundAttachment: 'fixed',
          backgroundPosition: 'center',
        }}
      >
        <BrowserRouter>
          <Routes>
            <Route path="/"                                      element={<UploadPage />} />
            <Route path="/dashboard/:sessionId"                  element={<Overview />} />
            <Route path="/dashboard/:sessionId/d/:distName"      element={<DistributorDetail />} />
          </Routes>
        </BrowserRouter>
        <Toaster position="top-right" richColors />
      </div>
    </ThemeContext.Provider>
  );
}

export default App;
