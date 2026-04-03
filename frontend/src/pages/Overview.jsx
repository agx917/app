import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Upload, TrendingUp, Package, AlertTriangle, CheckCircle,
  AlertCircle, ArrowUpRight, Users, BarChart2, Activity, Search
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
  if (Math.abs(num) >= 10000000) return (num / 10000000).toFixed(1) + 'Cr';
  if (Math.abs(num) >= 100000) return (num / 100000).toFixed(1) + 'L';
  if (Math.abs(num) >= 1000) return (num / 1000).toFixed(1) + 'K';
  return num.toFixed(decimals);
};

const STATUS_CONFIG = {
  out_of_stock: { label: 'Out of Stock', color: 'bg-red-100/80 dark:bg-red-500/15 text-red-700 dark:text-red-300',    dot: 'bg-red-500' },
  critical:     { label: 'Critical',     color: 'bg-red-50/80 dark:bg-red-500/10 text-red-600 dark:text-red-400',     dot: 'bg-red-400' },
  low:          { label: 'Low Stock',    color: 'bg-amber-50/80 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400', dot: 'bg-amber-400' },
  normal:       { label: 'Healthy',      color: 'bg-emerald-50/80 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400', dot: 'bg-emerald-500' },
  high:         { label: 'High Stock',   color: 'bg-blue-50/80 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400', dot: 'bg-blue-400' },
  overstock:    { label: 'Overstock',    color: 'bg-violet-50/80 dark:bg-violet-500/10 text-violet-600 dark:text-violet-400', dot: 'bg-violet-400' },
};

function KPICard({ label, value, sub, icon: Icon, colorClass, bgClass, testId, delay = '' }) {
  return (
    <div
      data-testid={testId}
      className={`glass-card rounded-2xl p-5 animate-fade-up ${delay} hover:-translate-y-0.5 hover:shadow-2xl transition-all duration-300`}
    >
      <div className="flex items-start justify-between mb-3">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest leading-tight">{label}</p>
        <div className={`w-8 h-8 rounded-xl ${bgClass} flex items-center justify-center flex-shrink-0`}>
          <Icon size={15} className={colorClass} strokeWidth={1.5} />
        </div>
      </div>
      <p className={`text-2xl font-black font-serif ${colorClass}`}>{value}</p>
      {sub && <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 font-mono">{sub}</p>}
    </div>
  );
}

function SkeletonRow() {
  return (
    <tr>
      {Array.from({ length: 11 }).map((_, i) => (
        <td key={i} className="px-4 py-3">
          <div className="h-3.5 rounded-md skeleton" style={{ width: `${55 + (i * 11) % 45}%` }} />
        </td>
      ))}
    </tr>
  );
}

const SORT_COLS = [
  { key: 'dist_name',         label: 'Distributor' },
  { key: 'primary_qty_mtd',   label: 'Primary MTD (Qty)' },
  { key: 'primary_value_mtd', label: 'Primary MTD (₹)' },
  { key: 'secondary_qty',     label: 'Secondary Qty' },
  { key: 'opening_stock',     label: 'Opening Stock' },
  { key: 'current_stock',     label: 'Current Stock' },
  { key: 'stock_days',        label: 'DOH (Days)' },
  { key: 'velocity',          label: 'Velocity/Day' },
];

export default function Overview() {
  const { sessionId } = useParams();
  const navigate      = useNavigate();
  const [data, setData]         = useState(null);
  const [loading, setLoading]   = useState(true);
  const [search, setSearch]     = useState('');
  const [sortCol, setSortCol]   = useState('primary_qty_mtd');
  const [sortDir, setSortDir]   = useState('desc');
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

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleSort = (col) => {
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortCol(col); setSortDir('desc'); }
  };

  const distributors = data?.distributors || [];
  const summary      = data?.summary || {};

  const filtered = distributors
    .filter(d => {
      const matchSearch = !search ||
        d.dist_name?.toLowerCase().includes(search.toLowerCase()) ||
        d.region?.toLowerCase().includes(search.toLowerCase()) ||
        d.zone?.toLowerCase().includes(search.toLowerCase());
      const matchStatus = statusFilter === 'all' || d.stock_status === statusFilter;
      return matchSearch && matchStatus;
    })
    .sort((a, b) => {
      const av = a[sortCol] ?? '', bv = b[sortCol] ?? '';
      if (typeof av === 'number') return sortDir === 'asc' ? av - bv : bv - av;
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });

  const SortIcon = ({ col }) => {
    if (sortCol !== col) return <span className="text-slate-300 dark:text-slate-600 ml-1">↕</span>;
    return <span className="text-blue-500 ml-1">{sortDir === 'asc' ? '↑' : '↓'}</span>;
  };

  return (
    <div className="min-h-screen transition-colors">
      <NavBar sessionId={sessionId} onRefresh={fetchData} dateRange={data?.date_range} />

      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 py-6 space-y-5">

        {/* KPI Row */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <KPICard label="Distributors"      value={summary.total_distributors || '—'} icon={Users}         colorClass="text-slate-700 dark:text-slate-300"   bgClass="bg-slate-200/60 dark:bg-slate-700/40"     testId="kpi-distributors"  delay="stagger-1" />
          <KPICard label="Primary MTD Qty"   value={fmt(summary.total_primary_qty)}    icon={TrendingUp}    colorClass="text-blue-700 dark:text-blue-400"     bgClass="bg-blue-100/60 dark:bg-blue-500/15"       testId="kpi-primary-qty"   delay="stagger-2"
            sub={`₹${fmt(summary.total_primary_value)}`} />
          <KPICard label="Secondary Qty"     value={fmt(summary.total_secondary_qty)}  icon={BarChart2}     colorClass="text-emerald-700 dark:text-emerald-400" bgClass="bg-emerald-100/60 dark:bg-emerald-500/15" testId="kpi-secondary-qty" delay="stagger-3"
            sub={`₹${fmt(summary.total_secondary_value)}`} />
          <KPICard label="Avg DOH"           value={`${summary.avg_doh || '—'}d`}      icon={Package}       colorClass="text-amber-700 dark:text-amber-400"   bgClass="bg-amber-100/60 dark:bg-amber-500/15"     testId="kpi-avg-doh"       delay="stagger-4"
            sub="Days on Hand" />
          <KPICard label="Critical"          value={summary.critical_count || 0}        icon={AlertTriangle} colorClass="text-rose-700 dark:text-rose-400"     bgClass="bg-rose-100/60 dark:bg-rose-500/15"       testId="kpi-critical"      delay="stagger-5"
            sub="< 7 days stock" />
          <KPICard label="Overstock"         value={summary.overstock_count || 0}       icon={Activity}      colorClass="text-violet-700 dark:text-violet-400" bgClass="bg-violet-100/60 dark:bg-violet-500/15"   testId="kpi-overstock"     delay="stagger-6"
            sub="> 45 days stock" />
        </div>

        {/* Controls bar */}
        <div className="glass-card rounded-2xl px-4 py-3 flex flex-wrap items-center gap-3 animate-fade-up stagger-2">
          <div className="flex items-center gap-2 flex-1 min-w-48">
            <Search size={14} className="text-slate-400 flex-shrink-0" />
            <input
              data-testid="search-distributor"
              type="text"
              placeholder="Search distributor, zone, region..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="text-sm bg-transparent outline-none text-slate-800 dark:text-slate-200 w-full placeholder:text-slate-400 dark:placeholder:text-slate-600"
            />
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {['all', 'critical', 'low', 'normal', 'overstock'].map(s => (
              <button
                key={s}
                data-testid={`filter-${s}`}
                onClick={() => setStatusFilter(s)}
                className={`text-xs px-2.5 py-1 rounded-lg font-semibold capitalize transition-all duration-200
                  ${statusFilter === s
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                    : 'bg-white/50 dark:bg-white/8 text-slate-600 dark:text-slate-400 hover:bg-white/80 dark:hover:bg-white/15'}`}
              >
                {s === 'all' ? 'All' : STATUS_CONFIG[s]?.label || s}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-400 dark:text-slate-500 font-mono">
            {filtered.length} / {distributors.length}
          </span>
        </div>

        {/* Files info bar */}
        {data?.files_uploaded && (
          <div className="flex flex-wrap gap-2 animate-fade-up stagger-1">
            {data.files_uploaded.map(f => (
              <span key={f} className="glass-card text-xs text-slate-500 dark:text-slate-400 px-3 py-1.5 rounded-lg font-mono flex items-center gap-1.5">
                <CheckCircle size={9} className="text-emerald-500" />
                {f.replace('_', ' ')}
              </span>
            ))}
            {data?.date_range && (
              <span className="glass-card text-xs text-blue-700 dark:text-blue-400 px-3 py-1.5 rounded-lg font-mono border-blue-200/50 dark:border-blue-500/20">
                {data.date_range.min} → {data.date_range.max}
                <span className="ml-1.5 font-bold">({data.date_range.days}d)</span>
              </span>
            )}
          </div>
        )}

        {/* Distributor Table */}
        <div className="glass-card rounded-2xl overflow-hidden animate-fade-up stagger-3" data-testid="distributor-table">
          <div className="overflow-x-auto">
            <table className="w-full text-sm data-table">
              <thead>
                <tr className="bg-white/30 dark:bg-white/5 border-b border-white/40 dark:border-white/8">
                  {SORT_COLS.map(col => (
                    <th
                      key={col.key}
                      onClick={() => handleSort(col.key)}
                      className="px-4 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer hover:text-slate-900 dark:hover:text-white whitespace-nowrap select-none transition-colors"
                    >
                      {col.label}<SortIcon col={col.key} />
                    </th>
                  ))}
                  <th className="px-4 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Status</th>
                  <th className="px-4 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Region</th>
                  <th className="px-4 py-3.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/20 dark:divide-white/5">
                {loading ? (
                  Array.from({ length: 8 }).map((_, i) => <SkeletonRow key={i} />)
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-16 text-center text-slate-400 dark:text-slate-500">
                      <Package size={32} className="mx-auto mb-3 opacity-40" strokeWidth={1} />
                      <p className="font-semibold text-sm">No distributors found</p>
                      <p className="text-xs mt-1 opacity-70">Try a different search or filter</p>
                    </td>
                  </tr>
                ) : filtered.map((dist) => {
                  const sc = STATUS_CONFIG[dist.stock_status] || STATUS_CONFIG.normal;
                  return (
                    <tr
                      key={dist.dist_name}
                      data-testid={`dist-row-${dist.dist_name}`}
                      className="hover:bg-white/25 dark:hover:bg-white/5 cursor-pointer transition-colors"
                      onClick={() => navigate(`/dashboard/${sessionId}/d/${encodeURIComponent(dist.dist_name)}`)}
                    >
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900 dark:text-white text-sm">{dist.dist_name}</p>
                        {dist.dist_id && dist.dist_id !== dist.dist_name && (
                          <p className="text-xs text-slate-400 dark:text-slate-500 font-mono mt-0.5">{dist.dist_id}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-blue-700 dark:text-blue-400 text-right font-semibold">{fmt(dist.primary_qty_mtd)}</td>
                      <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-400 text-right">₹{fmt(dist.primary_value_mtd)}</td>
                      <td className="px-4 py-3 font-mono text-emerald-700 dark:text-emerald-400 text-right font-semibold">{fmt(dist.secondary_qty)}</td>
                      <td className="px-4 py-3 font-mono text-slate-500 dark:text-slate-400 text-right">{fmt(dist.opening_stock)}</td>
                      <td className="px-4 py-3 font-mono font-bold text-slate-800 dark:text-slate-200 text-right">{fmt(dist.current_stock)}</td>
                      <td className="px-4 py-3 font-mono text-right">
                        <span className={
                          dist.stock_days < 10 ? 'text-rose-600 dark:text-rose-400 font-bold' :
                          dist.stock_days > 45 ? 'text-violet-600 dark:text-violet-400 font-bold' :
                          'text-slate-700 dark:text-slate-300'
                        }>
                          {dist.stock_days > 0 ? dist.stock_days.toFixed(1) + 'd' : '—'}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-500 dark:text-slate-400 text-right">
                        {dist.velocity > 0 ? dist.velocity.toFixed(1) : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`status-badge inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full ${sc.color}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${sc.dot} flex-shrink-0`} />
                          {sc.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs text-slate-400 dark:text-slate-500">
                          {dist.zone && <span>{dist.zone}</span>}
                          {dist.region && <span> · {dist.region}</span>}
                        </div>
                        {dist.super_name && (
                          <div className="text-xs text-slate-300 dark:text-slate-600 mt-0.5 truncate max-w-28">{dist.super_name}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          data-testid={`view-dist-${dist.dist_name}`}
                          className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-semibold whitespace-nowrap transition-colors"
                          onClick={(e) => { e.stopPropagation(); navigate(`/dashboard/${sessionId}/d/${encodeURIComponent(dist.dist_name)}`); }}
                        >
                          Deep Dive <ArrowUpRight size={11} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Empty state */}
        {!loading && distributors.length === 0 && (
          <div className="glass-card rounded-2xl text-center py-20 animate-fade-up">
            <AlertCircle size={40} className="mx-auto mb-3 text-slate-300 dark:text-slate-600" strokeWidth={1} />
            <p className="font-serif text-lg font-bold text-slate-600 dark:text-slate-400">No distributor data found</p>
            <p className="text-sm mt-1 text-slate-400 dark:text-slate-500">Upload a Stock Report or Primary Sales file with distributor information</p>
            <button
              onClick={() => navigate('/')}
              className="mt-5 inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm px-6 py-2.5 rounded-xl font-semibold shadow-lg shadow-blue-600/30 transition-all duration-300"
            >
              <Upload size={14} /> Upload Files
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
