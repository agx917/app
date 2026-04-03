import '@/App.css';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from '@/components/ui/sonner';
import UploadPage from '@/pages/UploadPage';
import Overview from '@/pages/Overview';
import DistributorDetail from '@/pages/DistributorDetail';

function App() {
  return (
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
  );
}

export default App;
