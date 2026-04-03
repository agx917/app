import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Upload, FileSpreadsheet, CheckCircle2, X, Loader2,
  ArrowRight, Sun, Moon, Zap
} from 'lucide-react';
import axios from 'axios';
import { toast } from 'sonner';
import { useTheme } from '@/App';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const HERO_IMG = "https://images.unsplash.com/photo-1713981910533-49bd42cafd60?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjY2NzF8MHwxfHNlYXJjaHwyfHxjb3Jwb3JhdGUlMjBhYnN0cmFjdCUyMGFyY2hpdGVjdHVyZXxlbnwwfHx8fDE3NzUyMDI2NTR8MA&ixlib=rb-4.1.0&q=85";

const FILE_SLOTS = [
  {
    key: 'primary_sales',
    label: 'Primary Sales',
    sublabel: 'Primary Order Report (V4)',
    description: 'Distributor dispatch orders — Order No, Date, Distributor, Product, Qty (StdUnit), Net Order Value',
    accent: 'blue',
    ring:   'ring-blue-400/40',
    border: 'border-blue-200/50 dark:border-blue-500/20',
    bg:     'bg-blue-50/80 dark:bg-blue-500/10',
    icon:   'text-blue-600 dark:text-blue-400',
    dot:    'bg-blue-500',
    required: true,
  },
  {
    key: 'secondary_sales',
    label: 'Secondary Sales',
    sublabel: 'Secondary Order Dump',
    description: 'Retailer-level offtake — Order Date, Distributor, Product, Qty (StdUnit), Sale Value, Beat, Outlet',
    accent: 'emerald',
    ring:   'ring-emerald-400/40',
    border: 'border-emerald-200/50 dark:border-emerald-500/20',
    bg:     'bg-emerald-50/80 dark:bg-emerald-500/10',
    icon:   'text-emerald-600 dark:text-emerald-400',
    dot:    'bg-emerald-500',
    required: false,
  },
  {
    key: 'stock_report',
    label: 'Opening / Closing Stock',
    sublabel: 'Stock Report V4 — Previous Month Closing',
    description: 'Stock per distributor per SKU — Opening, Closing, Primary, Secondary, Velocity, Stock Days',
    accent: 'amber',
    ring:   'ring-amber-400/40',
    border: 'border-amber-200/50 dark:border-amber-500/20',
    bg:     'bg-amber-50/80 dark:bg-amber-500/10',
    icon:   'text-amber-600 dark:text-amber-400',
    dot:    'bg-amber-500',
    required: false,
  },
];

export default function UploadPage() {
  const navigate = useNavigate();
  const { dark, toggle } = useTheme();
  const [files, setFiles]     = useState({});
  const [dragOver, setDragOver] = useState(null);
  const [uploading, setUploading] = useState(false);

  const handleFileSelect = useCallback((key, file) => {
    if (!file) return;
    const ext = '.' + file.name.split('.').pop().toLowerCase();
    if (!['.xlsx', '.xls', '.csv'].includes(ext)) {
      toast.error('Only Excel (.xlsx, .xls) and CSV files are supported');
      return;
    }
    setFiles(prev => ({ ...prev, [key]: file }));
    toast.success(`${file.name} selected`);
  }, []);

  const handleDrop = useCallback((e, key) => {
    e.preventDefault();
    setDragOver(null);
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(key, file);
  }, [handleFileSelect]);

  const removeFile = useCallback((key) => {
    setFiles(prev => { const n = { ...prev }; delete n[key]; return n; });
  }, []);

  const handleSubmit = async () => {
    if (Object.keys(files).length === 0) {
      toast.error('Please upload at least one file to generate the dashboard');
      return;
    }
    setUploading(true);
    const fd = new FormData();
    Object.entries(files).forEach(([k, f]) => fd.append(k, f));
    try {
      const res = await axios.post(`${API}/upload`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Files processed! Loading dashboard...');
      navigate(`/dashboard/${res.data.session_id}`);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Upload failed. Please check file format.');
    } finally {
      setUploading(false);
    }
  };

  const uploadedCount = Object.keys(files).length;

  return (
    <div className="min-h-screen transition-colors" data-testid="upload-page">
      {/* ── Navbar ── */}
      <header className="glass-nav sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-blue-600 rounded-xl flex items-center justify-center shadow-md shadow-blue-600/30">
              <FileSpreadsheet size={15} className="text-white" strokeWidth={1.5} />
            </div>
            <span className="text-base font-bold text-slate-900 dark:text-white font-serif tracking-tight">
              FMCG Intelligence
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              No database · All in-memory
            </div>
            <button
              data-testid="theme-toggle-upload"
              onClick={toggle}
              className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-white/40 dark:hover:bg-white/8 transition-all"
            >
              {dark
                ? <Sun  size={15} strokeWidth={1.5} className="text-amber-400" />
                : <Moon size={15} strokeWidth={1.5} />
              }
            </button>
          </div>
        </div>
      </header>

      {/* ── Main split layout ── */}
      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10 lg:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

          {/* ── Left: Upload zones ── */}
          <div className="lg:col-span-7 space-y-6 animate-fade-up">
            {/* Hero text */}
            <div>
              <div className="inline-flex items-center gap-2 bg-blue-500/10 dark:bg-blue-500/15 border border-blue-400/20 text-blue-700 dark:text-blue-300 text-xs font-semibold px-3 py-1.5 rounded-full mb-4 uppercase tracking-wider">
                <Zap size={11} strokeWidth={2} />
                Fuzzy Column Detection · Auto KPI Mapping · Dynamic Date Range
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 dark:text-white tracking-tight leading-tight mb-3">
                Upload Your<br />
                <span className="text-blue-600 dark:text-blue-400">FMCG Data Files</span>
              </h1>
              <p className="text-slate-500 dark:text-slate-400 text-base max-w-lg leading-relaxed">
                Upload Primary Sales, Secondary Sales, and Stock Reports. The dashboard auto-detects column headers and generates distributor deep-dive analytics instantly.
              </p>
            </div>

            {/* Upload zones */}
            <div className="space-y-3.5" data-testid="upload-zones">
              {FILE_SLOTS.map((slot, si) => {
                const file      = files[slot.key];
                const isDragging = dragOver === slot.key;
                return (
                  <div
                    key={slot.key}
                    data-testid={`upload-zone-${slot.key}`}
                    className={`glass-card rounded-2xl p-4 cursor-pointer transition-all duration-300
                      animate-fade-up stagger-${si + 1}
                      ${isDragging ? `ring-2 ${slot.ring} scale-[1.01]` : 'hover:scale-[1.005] hover:shadow-2xl'}
                    `}
                    onDrop={(e) => handleDrop(e, slot.key)}
                    onDragOver={(e) => { e.preventDefault(); setDragOver(slot.key); }}
                    onDragLeave={() => setDragOver(null)}
                    onClick={() => !file && document.getElementById(`file-input-${slot.key}`).click()}
                  >
                    <input
                      id={`file-input-${slot.key}`}
                      type="file"
                      className="hidden"
                      accept=".xlsx,.xls,.csv"
                      data-testid={`file-input-${slot.key}`}
                      onChange={(e) => handleFileSelect(slot.key, e.target.files[0])}
                    />

                    <div className="flex items-center gap-4">
                      {/* Icon */}
                      <div className={`flex-shrink-0 w-10 h-10 rounded-xl ${slot.bg} ${slot.border} border flex items-center justify-center`}>
                        <FileSpreadsheet size={18} className={slot.icon} strokeWidth={1.5} />
                      </div>

                      {/* Meta */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-sm font-bold text-slate-900 dark:text-white font-serif">
                            {slot.label}
                          </span>
                          {slot.required && (
                            <span className="text-xs bg-blue-100 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 px-1.5 py-0.5 rounded-md font-semibold">
                              Required
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 dark:text-slate-500 font-mono">{slot.sublabel}</p>
                        {!file && (
                          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 leading-relaxed">{slot.description}</p>
                        )}
                      </div>

                      {/* Status */}
                      {file ? (
                        <div className="flex items-center gap-2.5 flex-shrink-0">
                          <div className={`${slot.bg} ${slot.border} border rounded-xl px-3 py-2 text-right`}>
                            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate max-w-32">{file.name}</p>
                            <p className="text-xs text-slate-400 dark:text-slate-500">{(file.size / 1024).toFixed(1)} KB</p>
                          </div>
                          <CheckCircle2 size={18} className={`${slot.icon} flex-shrink-0`} strokeWidth={1.5} />
                          <button
                            data-testid={`remove-file-${slot.key}`}
                            onClick={(e) => { e.stopPropagation(); removeFile(slot.key); }}
                            className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-500/15 text-slate-400 hover:text-red-500 transition-colors"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex-shrink-0 text-center">
                          <Upload size={16} className="text-slate-300 dark:text-slate-600 mx-auto mb-1" strokeWidth={1.5} />
                          <p className={`text-xs font-semibold ${slot.icon}`}>Browse</p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Submit */}
            <div className="flex items-center gap-4 pt-2 animate-fade-up stagger-5">
              {uploadedCount > 0 && (
                <span className="text-sm text-slate-500 dark:text-slate-400">
                  <span className="font-bold text-slate-800 dark:text-slate-200">{uploadedCount}</span> file{uploadedCount > 1 ? 's' : ''} ready
                </span>
              )}
              <button
                data-testid="generate-dashboard-btn"
                onClick={handleSubmit}
                disabled={uploading || uploadedCount === 0}
                className={`inline-flex items-center gap-2.5 px-8 py-3.5 rounded-xl text-sm font-bold transition-all duration-300
                  ${uploadedCount > 0 && !uploading
                    ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-xl shadow-blue-600/30 hover:shadow-2xl hover:shadow-blue-600/40 hover:-translate-y-0.5 active:translate-y-0'
                    : 'bg-slate-200/60 dark:bg-slate-700/40 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                  }`}
              >
                {uploading ? (
                  <><Loader2 size={16} className="animate-spin" /> Processing files...</>
                ) : (
                  <><span className="font-serif">Generate Dashboard</span> <ArrowRight size={16} strokeWidth={2} /></>
                )}
              </button>
            </div>

            <p className="text-xs text-slate-400 dark:text-slate-500">
              Files are processed entirely in-memory · Not stored on any server · Upload any date range — dashboard adapts automatically
            </p>
          </div>

          {/* ── Right: Hero image ── */}
          <div className="hidden lg:block lg:col-span-5 sticky top-20 animate-fade-up stagger-2">
            <div className="glass-card rounded-3xl overflow-hidden">
              <div
                className="h-[520px] relative"
                style={{
                  backgroundImage: `url(${HERO_IMG})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              >
                {/* Gradient overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/70 via-slate-900/20 to-transparent" />

                {/* Bottom info overlay */}
                <div className="absolute bottom-0 left-0 right-0 p-6">
                  <div className="space-y-3">
                    {[
                      { label: 'Current Stock Formula', val: 'Opening + Primary − Secondary', accent: 'text-blue-300' },
                      { label: 'Analysis', val: 'SKU Deep Dive · DOH · Velocity · Recommendations', accent: 'text-emerald-300' },
                      { label: 'Timelines', val: 'Day-by-day Primary & Secondary Flowchart', accent: 'text-amber-300' },
                    ].map((item, i) => (
                      <div key={i} className="glass-card rounded-xl px-4 py-3">
                        <p className="text-xs text-slate-300 uppercase tracking-wider font-semibold">{item.label}</p>
                        <p className={`text-sm font-mono font-semibold mt-0.5 ${item.accent}`}>{item.val}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
