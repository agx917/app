import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Upload, RefreshCw, TrendingUp, TrendingDown, Package,
  AlertTriangle, CheckCircle, AlertCircle, Info,
  ArrowUpRight, Users, BarChart2, Activity, Search
} from 'lucide-react';
import axios from 'axios';
import { toast } from 'sonner';
import NavBar from '@/components/NavBar';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const fmt = (n, decimals = 0) => {
  if (n === undefined || n === null) return '—';
  const num = Number(n);
  if (isNaN(num)) return '—';
  if (Math.abs(num) >= 100000) return (num / 100000).toFixed(1) + 'L';
  if (Math.abs(num) >= 1000) return (num / 1000).toFixed(1) + 'K';
  return num.toFixed(decimals);
};

const STATUS_CONFIG = {
  out_of_stock: { label: 'Out of Stock', color: 'bg-red-100 text-red-700', dot: 'bg-red-500' },
  critical:     { label: 'Critical',     color: 'bg-red-50 text-red-600',  dot: 'bg-red-400' },
  low:          { label: 'Low Stock',    color: 'bg-amber-50 text-amber-700', dot: 'bg-amber-400' },
  normal:       { label: 'Healthy',      color: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  high:         { label: 'High Stock',   color: 'bg-blue-50 text-blue-600', dot: 'bg-blue-400' },
  overstock:    { label: 'Overstock',    color: 'bg-violet-50 text-violet-600', dot: 'bg-violet-400' },
};

function SummaryCard({ label, value, sub, icon: Icon, color = 'blue', testId }) {
  const colorMap = {
    blue:    { bg: 'bg-blue-50 dark:bg-blue-900/20',    text: 'text-blue-700 dark:text-blue-400',    icon: 'text-blue-500 dark:text-blue-400' },
    emerald: { bg: 'bg-emerald-50 dark:bg-emerald-900/20', text: 'text-emerald-700 dark:text-emerald-400', icon: 'text-emerald-500 dark:text-emerald-400' },
    amber:   { bg: 'bg-amber-50 dark:bg-amber-900/20',   text: 'text-amber-700 dark:text-amber-400',   icon: 'text-amber-500 dark:text-amber-400' },
    red:     { bg: 'bg-red-50 dark:bg-red-900/20',     text: 'text-red-700 dark:text-red-400',     icon: 'text-red-500 dark:text-red-400' },
    violet:  { bg: 'bg-violet-50 dark:bg-violet-900/20',  text: 'text-violet-700 dark:text-violet-400',  icon: 'text-violet-500 dark:text-violet-400' },
    slate:   { bg: 'bg-slate-50 dark:bg-slate-800',   text: 'text-slate-700 dark:text-slate-300',   icon: 'text-slate-500 dark:text-slate-400' },
  };
  const c = colorMap[color] || colorMap.blue;
  return (
    <div data-testid={testId} className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md p-4 flex items-start gap-3">
      <div className={`w-9 h-9 rounded-md ${c.bg} flex items-center justify-center flex-shrink-0`}>
        <Icon size={18} className={c.icon} strokeWidth={1.5} />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-gray-400 dark:text-gray-500 mb-0.5 uppercase tracking-wider font-semibold">{label}</p>
        <p className={`text-2xl font-black ${c.text}`} style={{ fontFamily: "'Times New Roman', Times, serif" }}>{value}</p>
        {sub && <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

function SkeletonRow() {
  return (
    <tr>
      {[1,2,3,4,5,6,7,8,9].map(i => (
        <td key={i} className="px-4 py-3">
          <div className="h-3.5 bg-gray-100 rounded skeleton" style={{ width: `${60 + (i * 7) % 40}%` }} />
        </td>
      ))}
    </tr>
  );
}

const SORT_COLS = [
  { key: 'dist_name', label: 'Distributor' },
  { key: 'primary_qty_mtd', label: 'Primary MTD (Qty)' },
  { key: 'primary_value_mtd', label: 'Primary MTD (₹)' },
  { key: 'secondary_qty', label: 'Secondary Qty' },
  { key: 'opening_stock', label: 'Opening Stock' },
  { key: 'closing_stock', label: 'Closing Stock' },
  { key: 'current_stock', label: 'Current Stock' },
  { key: 'stock_days', label: 'DOH (Days)' },
  { key: 'velocity', label: 'Velocity/Day' },
];

export default function Overview() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortCol, setSortCol] = useState('primary_qty_mtd');
  const [sortDir, setSortDir] = useState('desc');
  const [statusFilter, setStatusFilter] = useState('all');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/session/${sessionId}/distributors`);
      setData(res.data);
    } catch (err) {
      if (err.response?.status === 404) {
        toast.error('Session expired. Please re-upload your files.');
        navigate('/');
      } else {
        toast.error('Failed to load dashboard data');
      }
    } finally {
      setLoading(false);
    }
  }, [sessionId, navigate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSort = (col) => {
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortCol(col); setSortDir('desc'); }
  };

  const distributors = data?.distributors || [];
  const summary = data?.summary || {};

  const filtered = distributors
    .filter(d => {
      const matchSearch = !search || d.dist_name?.toLowerCase().includes(search.toLowerCase()) ||
        d.region?.toLowerCase().includes(search.toLowerCase()) ||
        d.zone?.toLowerCase().includes(search.toLowerCase());
      const matchStatus = statusFilter === 'all' || d.stock_status === statusFilter;
      return matchSearch && matchStatus;
    })
    .sort((a, b) => {
      const av = a[sortCol] ?? '';
      const bv = b[sortCol] ?? '';
      if (typeof av === 'number') return sortDir === 'asc' ? av - bv : bv - av;
      return sortDir === 'asc' ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
    });

  const SortIcon = ({ col }) => {
    if (sortCol !== col) return <span className="text-gray-300 ml-1">↕</span>;
    return <span className="text-blue-600 ml-1">{sortDir === 'asc' ? '↑' : '↓'}</span>;
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gray-950 transition-colors">
      <NavBar sessionId={sessionId} onRefresh={fetchData} dateRange={data?.date_range} />

      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 py-6">
        {/* Summary KPI Row */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
          <SummaryCard label="Distributors" value={summary.total_distributors || '—'} icon={Users} color="slate" testId="kpi-distributors" />
          <SummaryCard label="Primary MTD Qty" value={fmt(summary.total_primary_qty)} sub={`₹${fmt(summary.total_primary_value)}`} icon={TrendingUp} color="blue" testId="kpi-primary-qty" />
          <SummaryCard label="Secondary Qty" value={fmt(summary.total_secondary_qty)} sub={`₹${fmt(summary.total_secondary_value)}`} icon={BarChart2} color="emerald" testId="kpi-secondary-qty" />
          <SummaryCard label="Avg DOH" value={`${summary.avg_doh || '—'}d`} sub="Days on Hand" icon={Package} color="amber" testId="kpi-avg-doh" />
          <SummaryCard label="Critical" value={summary.critical_count || 0} sub="< 7 days stock" icon={AlertTriangle} color="red" testId="kpi-critical" />
          <SummaryCard label="Overstock" value={summary.overstock_count || 0} sub="> 45 days stock" icon={Activity} color="violet" testId="kpi-overstock" />
        </div>

        {/* Controls */}
        <div className="bg-white border border-gray-200 rounded-md px-4 py-3 flex flex-wrap items-center gap-3 mb-4">
          <div className="flex items-center gap-2 flex-1 min-w-48">
            <Search size={15} className="text-gray-400" />
            <input
              data-testid="search-distributor"
              type="text"
              placeholder="Search distributor, zone, region..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="text-sm outline-none text-gray-700 w-full placeholder:text-gray-300"
            />
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {['all', 'critical', 'low', 'normal', 'overstock'].map(s => (
              <button
                key={s}
                data-testid={`filter-${s}`}
                onClick={() => setStatusFilter(s)}
                className={`text-xs px-2.5 py-1 rounded-md font-semibold capitalize transition-colors
                  ${statusFilter === s ? 'bg-blue-700 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
              >
                {s === 'all' ? 'All' : STATUS_CONFIG[s]?.label || s}
              </button>
            ))}
          </div>
          <span className="text-xs text-gray-400 font-mono">
            {filtered.length} / {distributors.length} distributors
          </span>
        </div>

        {/* Files uploaded info */}
        {data?.files_uploaded && (
          <div className="flex flex-wrap gap-2 mb-4">
            {data.files_uploaded.map(f => (
              <span key={f} className="text-xs bg-white border border-gray-200 text-gray-500 px-2.5 py-1 rounded-full font-mono flex items-center gap-1.5">
                <CheckCircle size={10} className="text-emerald-500" />
                {f.replace('_', ' ')}
              </span>
            ))}
            {data?.date_range && (
              <span className="text-xs bg-blue-50 border border-blue-100 text-blue-600 px-2.5 py-1 rounded-full font-mono">
                {data.date_range.min} → {data.date_range.max} ({data.date_range.days}d)
              </span>
            )}
          </div>
        )}

        {/* Distributor Table */}
        <div className="bg-white border border-gray-200 rounded-md overflow-hidden" data-testid="distributor-table">
          <div className="overflow-x-auto">
            <table className="w-full text-sm data-table">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  {SORT_COLS.map(col => (
                    <th
                      key={col.key}
                      onClick={() => handleSort(col.key)}
                      className="px-4 py-3 text-left text-xs font-bold text-gray-500 uppercase tracking-wider cursor-pointer hover:text-gray-800 whitespace-nowrap select-none"
                    >
                      {col.label}<SortIcon col={col.key} />
                    </th>
                  ))}
                  <th className="px-4 py-3 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Info</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  Array.from({ length: 8 }).map((_, i) => <SkeletonRow key={i} />)
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="px-4 py-12 text-center text-gray-400">
                      <Package size={32} className="mx-auto mb-2 text-gray-300" strokeWidth={1} />
                      <p className="text-sm font-medium">No distributors found</p>
                      <p className="text-xs text-gray-300 mt-1">Try a different search or filter</p>
                    </td>
                  </tr>
                ) : filtered.map((dist) => {
                  const sc = STATUS_CONFIG[dist.stock_status] || STATUS_CONFIG.normal;
                  return (
                    <tr
                      key={dist.dist_name}
                      data-testid={`dist-row-${dist.dist_name}`}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                      onClick={() => navigate(`/dashboard/${sessionId}/d/${encodeURIComponent(dist.dist_name)}`)}
                    >
                      <td className="px-4 py-3">
                        <div>
                          <p className="font-semibold text-gray-900 text-sm">{dist.dist_name}</p>
                          {dist.dist_id && dist.dist_id !== dist.dist_name && (
                            <p className="text-xs text-gray-400 font-mono">{dist.dist_id}</p>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-gray-800 text-right">{fmt(dist.primary_qty_mtd)}</td>
                      <td className="px-4 py-3 font-mono text-gray-800 text-right">₹{fmt(dist.primary_value_mtd)}</td>
                      <td className="px-4 py-3 font-mono text-gray-800 text-right">{fmt(dist.secondary_qty)}</td>
                      <td className="px-4 py-3 font-mono text-gray-600 text-right">{fmt(dist.opening_stock)}</td>
                      <td className="px-4 py-3 font-mono text-gray-600 text-right">{fmt(dist.closing_stock)}</td>
                      <td className="px-4 py-3 font-mono font-semibold text-gray-800 text-right">{fmt(dist.current_stock)}</td>
                      <td className="px-4 py-3 font-mono text-gray-700 text-right">
                        <span className={dist.stock_days < 10 ? 'text-red-600 font-bold' : dist.stock_days > 45 ? 'text-violet-600 font-bold' : ''}>
                          {dist.stock_days > 0 ? dist.stock_days.toFixed(1) : '—'}d
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-gray-600 text-right">{dist.velocity > 0 ? dist.velocity.toFixed(1) : '—'}</td>
                      <td className="px-4 py-3">
                        <span className={`status-badge inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full ${sc.color}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${sc.dot}`} />
                          {sc.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs text-gray-400">
                          {dist.zone && <span>{dist.zone}</span>}
                          {dist.region && <span> · {dist.region}</span>}
                        </div>
                        {dist.super_name && (
                          <div className="text-xs text-gray-300 mt-0.5">{dist.super_name}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          data-testid={`view-dist-${dist.dist_name}`}
                          className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-semibold whitespace-nowrap"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/dashboard/${sessionId}/d/${encodeURIComponent(dist.dist_name)}`);
                          }}
                        >
                          Deep Dive <ArrowUpRight size={12} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Empty state if no files */}
        {!loading && distributors.length === 0 && (
          <div className="text-center py-16 text-gray-400">
            <Info size={40} className="mx-auto mb-3 text-gray-300" strokeWidth={1} />
            <p className="text-base font-semibold text-gray-500">No distributor data found</p>
            <p className="text-sm mt-1">Upload a Stock Report or Primary Sales file with distributor information</p>
            <button
              onClick={() => navigate('/')}
              className="mt-4 inline-flex items-center gap-2 bg-blue-700 text-white text-sm px-5 py-2 rounded-md hover:bg-blue-800 transition-colors"
            >
              <Upload size={14} /> Upload Files
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
