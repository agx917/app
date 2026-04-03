import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, FileSpreadsheet, CheckCircle2, AlertCircle, ArrowRight, X, Loader2, Lock } from 'lucide-react';
import axios from 'axios';
import { toast } from 'sonner';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const FILE_SLOTS = [
  {
    key: 'primary_sales',
    label: 'Primary Sales',
    sublabel: 'Primary Order Report',
    description: 'Distributor dispatch orders, invoice data, primary offtake records (V4 format supported)',
    color: 'blue',
    borderColor: 'border-blue-200',
    bgColor: 'bg-blue-50',
    iconColor: 'text-blue-600',
    badgeColor: 'bg-blue-100 text-blue-700',
    dotColor: 'bg-blue-600',
    required: true,
  },
  {
    key: 'secondary_sales',
    label: 'Secondary Sales',
    sublabel: 'Secondary Order Dump',
    description: 'Retailer-level secondary offtake, market sales dump with distributor & product details',
    color: 'emerald',
    borderColor: 'border-emerald-200',
    bgColor: 'bg-emerald-50',
    iconColor: 'text-emerald-600',
    badgeColor: 'bg-emerald-100 text-emerald-700',
    dotColor: 'bg-emerald-600',
    required: false,
  },
  {
    key: 'stock_report',
    label: 'Stock Report',
    sublabel: 'Opening / Closing Stock (V4)',
    description: 'Opening & closing stock with primary/secondary sales, velocity & stock days per SKU',
    color: 'amber',
    borderColor: 'border-amber-200',
    bgColor: 'bg-amber-50',
    iconColor: 'text-amber-600',
    badgeColor: 'bg-amber-100 text-amber-700',
    dotColor: 'bg-amber-600',
    required: false,
  },
  {
    key: 'reference_stock',
    label: 'Reference Opening Stock',
    sublabel: 'Previous Month Closing (Frozen)',
    description: 'Previous month\'s closing stock — used as opening reference for current period. This file is locked as baseline.',
    color: 'slate',
    borderColor: 'border-slate-200',
    bgColor: 'bg-slate-50',
    iconColor: 'text-slate-500',
    badgeColor: 'bg-slate-100 text-slate-600',
    dotColor: 'bg-slate-400',
    required: false,
    frozen: true,
  },
];

export default function UploadPage() {
  const navigate = useNavigate();
  const [files, setFiles] = useState({});
  const [dragOver, setDragOver] = useState(null);
  const [uploading, setUploading] = useState(false);

  const handleFileSelect = useCallback((key, file) => {
    if (!file) return;
    const allowed = ['.xlsx', '.xls', '.csv'];
    const ext = '.' + file.name.split('.').pop().toLowerCase();
    if (!allowed.includes(ext)) {
      toast.error(`Only Excel (.xlsx, .xls) and CSV files are supported`);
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

  const handleDragOver = useCallback((e, key) => {
    e.preventDefault();
    setDragOver(key);
  }, []);

  const handleDragLeave = useCallback(() => {
    setDragOver(null);
  }, []);

  const removeFile = useCallback((key) => {
    setFiles(prev => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const handleSubmit = async () => {
    if (Object.keys(files).length === 0) {
      toast.error('Please upload at least one file to generate the dashboard');
      return;
    }

    setUploading(true);
    const formData = new FormData();
    Object.entries(files).forEach(([key, file]) => {
      formData.append(key, file);
    });

    try {
      const res = await axios.post(`${API}/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const { session_id } = res.data;
      toast.success('Files processed successfully! Loading dashboard...');
      navigate(`/dashboard/${session_id}`);
    } catch (err) {
      const msg = err.response?.data?.detail || 'Upload failed. Please check file format.';
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const uploadedCount = Object.keys(files).length;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-blue-700 rounded-md flex items-center justify-center">
              <FileSpreadsheet size={16} className="text-white" strokeWidth={1.5} />
            </div>
            <div>
              <h1 className="text-lg font-black text-gray-900" style={{ fontFamily: 'Chivo, sans-serif' }}>
                FMCG Intelligence
              </h1>
              <p className="text-xs text-gray-500" style={{ fontFamily: 'IBM Plex Mono, monospace' }}>
                Dynamic Distribution Dashboard
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
            No database · All in-memory · Fully dynamic
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-6 py-12">
        {/* Hero */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-2 bg-blue-50 border border-blue-100 text-blue-700 text-xs font-semibold px-3 py-1.5 rounded-full mb-4 uppercase tracking-wider">
            <span>Fuzzy Column Detection · Auto KPI Mapping · Dynamic Date Ranges</span>
          </div>
          <h2 className="text-4xl font-black text-gray-900 mb-3" style={{ fontFamily: 'Chivo, sans-serif' }}>
            Upload Your FMCG Data Files
          </h2>
          <p className="text-gray-500 text-base max-w-xl mx-auto">
            Upload Primary Sales, Secondary Sales, and Stock Reports. The dashboard auto-detects column headers and generates distributor-level deep-dive analytics.
          </p>
        </div>

        {/* Upload Zones Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-8" data-testid="upload-zones">
          {FILE_SLOTS.map((slot) => {
            const file = files[slot.key];
            const isDragging = dragOver === slot.key;

            return (
              <div
                key={slot.key}
                data-testid={`upload-zone-${slot.key}`}
                className={`relative rounded-lg border-2 border-dashed p-6 cursor-pointer transition-all duration-200
                  ${isDragging ? `${slot.borderColor} ${slot.bgColor}` : file ? 'border-gray-300 bg-white' : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50'}
                `}
                onDrop={(e) => handleDrop(e, slot.key)}
                onDragOver={(e) => handleDragOver(e, slot.key)}
                onDragLeave={handleDragLeave}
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

                {/* Header row */}
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className={`w-2.5 h-2.5 rounded-full ${slot.dotColor}`} />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-gray-900" style={{ fontFamily: 'Chivo, sans-serif' }}>
                          {slot.label}
                        </span>
                        {slot.required && (
                          <span className="text-xs bg-blue-100 text-blue-600 px-1.5 py-0.5 rounded font-semibold">Required</span>
                        )}
                        {slot.frozen && (
                          <span className="flex items-center gap-1 text-xs bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-semibold">
                            <Lock size={9} /> Frozen Ref
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-400 mt-0.5" style={{ fontFamily: 'IBM Plex Mono, monospace' }}>
                        {slot.sublabel}
                      </p>
                    </div>
                  </div>
                  {file ? (
                    <button
                      data-testid={`remove-file-${slot.key}`}
                      onClick={(e) => { e.stopPropagation(); removeFile(slot.key); }}
                      className="p-1 rounded-md hover:bg-red-50 text-gray-400 hover:text-red-500 transition-colors"
                    >
                      <X size={14} />
                    </button>
                  ) : (
                    <Upload size={16} className="text-gray-300" strokeWidth={1.5} />
                  )}
                </div>

                {/* Content */}
                {file ? (
                  <div className={`flex items-center gap-3 p-3 rounded-md ${slot.bgColor}`}>
                    <CheckCircle2 size={20} className={slot.iconColor} strokeWidth={1.5} />
                    <div>
                      <p className="text-sm font-semibold text-gray-800">{file.name}</p>
                      <p className="text-xs text-gray-500">{(file.size / 1024).toFixed(1)} KB</p>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-4">
                    <FileSpreadsheet size={28} className="text-gray-300 mx-auto mb-2" strokeWidth={1} />
                    <p className="text-sm text-gray-500">{slot.description}</p>
                    <p className="text-xs text-gray-400 mt-2">
                      Drop .xlsx / .xls / .csv here or <span className={`font-semibold ${slot.iconColor}`}>click to browse</span>
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Info strip */}
        <div className="flex flex-wrap items-center gap-4 bg-white border border-gray-200 rounded-lg px-5 py-3 mb-8 text-xs text-gray-500">
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 bg-blue-600 rounded-full" />
            <span>Primary Sales — orders, qty, value, product, distributor, date</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 bg-emerald-500 rounded-full" />
            <span>Secondary Sales — retailer offtake, secondary qty &amp; value</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 bg-amber-500 rounded-full" />
            <span>Stock Report — opening/closing stock, velocity, DOH per SKU</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Lock size={10} className="text-slate-400" />
            <span>Reference — previous month closing = current opening baseline</span>
          </div>
        </div>

        {/* Submit */}
        <div className="flex items-center justify-center gap-4">
          {uploadedCount > 0 && (
            <span className="text-sm text-gray-500">
              <span className="font-semibold text-gray-800">{uploadedCount}</span> file{uploadedCount > 1 ? 's' : ''} ready
            </span>
          )}
          <button
            data-testid="generate-dashboard-btn"
            onClick={handleSubmit}
            disabled={uploading || uploadedCount === 0}
            className={`inline-flex items-center gap-2.5 px-8 py-3 rounded-md text-sm font-bold transition-colors
              ${uploadedCount > 0 && !uploading
                ? 'bg-blue-700 text-white hover:bg-blue-800'
                : 'bg-gray-100 text-gray-400 cursor-not-allowed'
              }`}
            style={{ fontFamily: 'Chivo, sans-serif' }}
          >
            {uploading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Processing files...
              </>
            ) : (
              <>
                Generate Dashboard
                <ArrowRight size={16} strokeWidth={2} />
              </>
            )}
          </button>
        </div>

        {/* Bottom note */}
        <p className="text-center text-xs text-gray-400 mt-6">
          Files are processed in-memory · Not stored on any server · Upload any date range — dashboard adapts automatically
        </p>
      </div>
    </div>
  );
}
