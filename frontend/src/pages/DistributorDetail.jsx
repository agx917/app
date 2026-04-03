import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Package, TrendingUp, TrendingDown, AlertTriangle,
  CheckCircle, ChevronDown, ChevronUp, Activity, BarChart2,
  Calendar, ShoppingCart, Zap, Target, Info, ArrowRight,
  Layers, TrendingDown as TrendDown
} from 'lucide-react';
import {
  ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend, BarChart, Cell, AreaChart, Area
} from 'recharts';
import axios from 'axios';
import { toast } from 'sonner';
import NavBar from '@/components/NavBar';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const CHART_COLORS = ['#1D4ED8','#059669','#D97706','#DC2626','#8B5CF6','#06B6D4','#F59E0B','#10B981','#EF4444','#A78BFA'];

const fmt = (n, decimals = 0) => {
  if (n === undefined || n === null || n === '') return '—';
  const num = Number(n);
  if (isNaN(num)) return '—';
  if (Math.abs(num) >= 10000000) return (num / 10000000).toFixed(1) + 'Cr';
  if (Math.abs(num) >= 100000) return (num / 100000).toFixed(1) + 'L';
  if (Math.abs(num) >= 1000) return (num / 1000).toFixed(1) + 'K';
  return num.toFixed(decimals);
};

const STATUS_CONFIG = {
  out_of_stock: { label:'Out of Stock', bg:'bg-red-100 dark:bg-red-900/30',     text:'text-red-700 dark:text-red-400',    dot:'bg-red-500' },
  critical:     { label:'Critical',     bg:'bg-red-50 dark:bg-red-900/20',       text:'text-red-600 dark:text-red-400',    dot:'bg-red-400' },
  low:          { label:'Low Stock',    bg:'bg-amber-50 dark:bg-amber-900/20',   text:'text-amber-700 dark:text-amber-400',dot:'bg-amber-400' },
  normal:       { label:'Healthy',      bg:'bg-emerald-50 dark:bg-emerald-900/20',text:'text-emerald-700 dark:text-emerald-400',dot:'bg-emerald-500' },
  high:         { label:'High Stock',   bg:'bg-blue-50 dark:bg-blue-900/20',     text:'text-blue-600 dark:text-blue-400',  dot:'bg-blue-400' },
  overstock:    { label:'Overstock',    bg:'bg-violet-50 dark:bg-violet-900/20', text:'text-violet-600 dark:text-violet-400',dot:'bg-violet-400' },
};

function StatusDot({ status }) {
  const sc = STATUS_CONFIG[status] || STATUS_CONFIG.normal;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold ${sc.bg} ${sc.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${sc.dot}`} />
      {sc.label}
    </span>
  );
}

function KPICard({ label, value, sub, icon: Icon, colorClass='text-blue-700 dark:text-blue-400', bgClass='bg-blue-50 dark:bg-blue-900/20', testId }) {
  return (
    <div data-testid={testId} className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md p-4">
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">{label}</p>
        <div className={`w-7 h-7 rounded-md ${bgClass} flex items-center justify-center`}>
          <Icon size={14} className={colorClass} strokeWidth={1.5} />
        </div>
      </div>
      <p className={`text-2xl font-black ${colorClass}`} style={{ fontFamily:"'Times New Roman',Times,serif" }}>{value}</p>
      {sub && <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">{sub}</p>}
    </div>
  );
}

function SkeletonBlock({ h='h-8', w='w-full' }) {
  return <div className={`${h} ${w} bg-gray-100 dark:bg-gray-700 rounded skeleton`} />;
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-lg rounded-md p-3 text-xs">
      <p className="font-semibold text-gray-700 dark:text-gray-300 mb-1">{label}</p>
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2 mt-0.5">
          <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
          <span className="text-gray-500 dark:text-gray-400">{p.name}:</span>
          <span className="font-mono font-semibold text-gray-800 dark:text-gray-200">{fmt(p.value, 1)}</span>
        </div>
      ))}
    </div>
  );
}

// ============================
// HORIZONTAL FUNNEL CHART (Stock Flow Waterfall)
// ============================
function StockFunnelChart({ flow }) {
  const stages = [
    { label: 'Opening Stock', subLabel: '(Prev Month Closing)', value: flow.opening || 0, valueLabel: fmt(flow.opening), color: '#1D4ED8', prefix: '' },
    { label: '+ Primary In',  subLabel: 'Current Period', value: flow.primary_in || 0, valueLabel: fmt(flow.primary_in), color: '#059669', prefix: '+' },
    { label: '− Secondary Out', subLabel: 'Units Sold', value: flow.secondary_out || 0, valueLabel: fmt(flow.secondary_out), color: '#DC2626', prefix: '−' },
    { label: '= Current Stock', subLabel: 'Bal. in Hand', value: flow.current || 0, valueLabel: fmt(flow.current), color: '#7C3AED', prefix: '=' },
  ];

  const maxVal = Math.max(...stages.map(s => s.value), 1);

  return (
    <div className="space-y-4" data-testid="stock-funnel-chart">
      <h3 className="text-sm font-bold text-gray-800 dark:text-gray-200" style={{ fontFamily:"'Times New Roman',Times,serif" }}>
        Stock Flow — Funnel View
      </h3>
      {stages.map((stage, i) => (
        <div key={i} className="group">
          <div className="flex items-center justify-between mb-1.5">
            <div>
              <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{stage.label}</span>
              <span className="text-xs text-gray-400 dark:text-gray-500 ml-1.5">{stage.subLabel}</span>
            </div>
            <span className="font-mono font-bold text-sm" style={{ color: stage.color }}>
              {stage.prefix}{stage.valueLabel}
            </span>
          </div>
          <div className="relative h-7 bg-gray-100 dark:bg-gray-700 rounded-md overflow-hidden">
            <div
              className="h-full rounded-md funnel-bar flex items-center justify-end pr-2 transition-all duration-700"
              style={{
                width: `${Math.max(2, (stage.value / maxVal) * 100)}%`,
                background: stage.color,
                opacity: 0.88,
              }}
            >
              {(stage.value / maxVal) > 0.2 && (
                <span className="text-white text-xs font-bold font-mono">{stage.valueLabel}</span>
              )}
            </div>
          </div>
          {i < stages.length - 1 && (
            <div className="flex items-center mt-2 ml-2">
              <div className="w-px h-3 bg-gray-300 dark:bg-gray-600 ml-3" />
            </div>
          )}
        </div>
      ))}
      {/* Value breakdown row */}
      <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
        {[
          { l: 'Opening Value', v: flow.opening_value, c: 'text-blue-700 dark:text-blue-400' },
          { l: 'Primary Value', v: flow.primary_value, c: 'text-emerald-700 dark:text-emerald-400' },
          { l: 'Current Value', v: flow.current_value, c: 'text-violet-700 dark:text-violet-400' },
        ].map((item, i) => (
          <div key={i} className="bg-gray-50 dark:bg-gray-700/50 rounded-md p-2 text-center">
            <p className="text-gray-400 dark:text-gray-500 truncate">{item.l}</p>
            <p className={`font-mono font-bold ${item.c} mt-0.5`}>₹{fmt(item.v)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================
// OVERVIEW TAB
// ============================
function OverviewTab({ detail, loading }) {
  if (loading) return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[1,2,3,4].map(i => <div key={i} className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md p-4 h-24 skeleton" />)}
      </div>
      <div className="h-64 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md skeleton" />
    </div>
  );

  const kpis = detail?.kpis || {};
  const flow = detail?.stock_flow || {};
  const trend = detail?.daily_trend || [];
  const cats = detail?.category_breakdown || [];

  return (
    <div className="space-y-4">
      {/* KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <KPICard label="Opening Stock" value={fmt(kpis.opening_stock)} sub={`₹${fmt(kpis.opening_value)}`}
          icon={Package} colorClass="text-slate-600 dark:text-slate-400" bgClass="bg-slate-50 dark:bg-slate-800" testId="dist-kpi-opening" />
        <KPICard label="Primary (MTD)" value={fmt(kpis.primary_qty)} sub={`₹${fmt(kpis.primary_value)}`}
          icon={TrendingUp} colorClass="text-blue-700 dark:text-blue-400" bgClass="bg-blue-50 dark:bg-blue-900/20" testId="dist-kpi-primary" />
        <KPICard label="Secondary (MTD)" value={fmt(kpis.secondary_qty)} sub={`₹${fmt(kpis.secondary_value)}`}
          icon={BarChart2} colorClass="text-emerald-700 dark:text-emerald-400" bgClass="bg-emerald-50 dark:bg-emerald-900/20" testId="dist-kpi-secondary" />
        <KPICard label="Current Stock" value={fmt(kpis.current_stock)} sub={`₹${fmt(kpis.current_value)}`}
          icon={Activity} colorClass="text-indigo-700 dark:text-indigo-400" bgClass="bg-indigo-50 dark:bg-indigo-900/20" testId="dist-kpi-current" />
        <KPICard label="Velocity /day" value={kpis.velocity > 0 ? kpis.velocity.toFixed(2) : '—'}
          sub="Std Units" icon={Zap} colorClass="text-amber-700 dark:text-amber-400" bgClass="bg-amber-50 dark:bg-amber-900/20" testId="dist-kpi-velocity" />
        <KPICard label="DOH" value={kpis.stock_days > 0 ? `${kpis.stock_days.toFixed(1)}d` : '—'}
          sub="Days on Hand" icon={Target} colorClass="text-rose-700 dark:text-rose-400" bgClass="bg-rose-50 dark:bg-rose-900/20" testId="dist-kpi-doh" />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Daily Trend */}
        <div className="lg:col-span-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md p-5" data-testid="daily-trend-chart">
          <h3 className="text-sm font-bold text-gray-800 dark:text-gray-200 mb-4" style={{ fontFamily:"'Times New Roman',Times,serif" }}>
            Daily Primary vs Secondary — Units
          </h3>
          {trend.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <ComposedChart data={trend} margin={{ top:0, right:8, bottom:0, left:0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize:10, fontFamily:'IBM Plex Mono' }} tickFormatter={v => v?.slice(5)} />
                <YAxis tick={{ fontSize:10, fontFamily:'IBM Plex Mono' }} />
                <Tooltip content={<CustomTooltip />} />
                <Legend iconSize={10} wrapperStyle={{ fontSize:11 }} />
                <Bar dataKey="primary_qty" name="Primary Qty" fill="#1D4ED8" opacity={0.85} radius={[2,2,0,0]} />
                <Line dataKey="secondary_qty" name="Secondary Qty" stroke="#059669" strokeWidth={2} dot={{ r:3, fill:'#059669' }} type="monotone" />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-40 flex items-center justify-center text-gray-300 dark:text-gray-600 text-sm">
              <div className="text-center">
                <Calendar size={28} className="mx-auto mb-2" strokeWidth={1} />
                <p className="text-gray-400 dark:text-gray-500">No date-wise data (Date column may be missing)</p>
              </div>
            </div>
          )}
        </div>

        {/* Stock Funnel */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md p-5" data-testid="stock-funnel">
          <StockFunnelChart flow={flow} />
        </div>
      </div>

      {/* Category breakdown with horizontal funnel */}
      {cats.length > 0 && (
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md p-5" data-testid="category-chart">
          <h3 className="text-sm font-bold text-gray-800 dark:text-gray-200 mb-4" style={{ fontFamily:"'Times New Roman',Times,serif" }}>
            Category Breakdown — Primary Units
          </h3>
          <ResponsiveContainer width="100%" height={Math.max(200, cats.length * 36)}>
            <BarChart data={cats} layout="vertical" margin={{ top:0, right:60, bottom:0, left:100 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
              <XAxis type="number" tick={{ fontSize:10, fontFamily:'IBM Plex Mono' }} />
              <YAxis dataKey="name" type="category" tick={{ fontSize:10, fontFamily:'IBM Plex Mono' }} width={98} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="value" name="Qty" radius={[0,4,4,0]}>
                {cats.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

// ============================
// SKU DEEP DIVE TAB
// ============================
function SKUTab({ skuData, skuDaily, loadingSkus, loadingDaily }) {
  const [sortCol, setSortCol] = useState('primary_qty');
  const [sortDir, setSortDir] = useState('desc');
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(null);

  if (loadingSkus) return <div className="h-64 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md skeleton" />;

  const skus = (skuData?.skus || [])
    .filter(s => !search || s.sku_name?.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      const av = a[sortCol] ?? 0, bv = b[sortCol] ?? 0;
      if (typeof av === 'number') return sortDir === 'asc' ? av - bv : bv - av;
      return sortDir === 'asc' ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
    });

  const handleSort = (col) => {
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortCol(col); setSortDir('desc'); }
  };

  const SortIcon = ({ col }) => sortCol === col
    ? <span className="text-blue-600 ml-1">{sortDir === 'asc' ? '↑' : '↓'}</span>
    : <span className="text-gray-300 dark:text-gray-600 ml-1">↕</span>;

  const cols = [
    { key:'sku_name', label:'SKU / Product' },
    { key:'primary_qty', label:'Primary MTD' },
    { key:'primary_value', label:'Primary ₹' },
    { key:'secondary_qty', label:'Secondary Sold' },
    { key:'secondary_value', label:'Secondary ₹' },
    { key:'opening_stock', label:'Opening' },
    { key:'current_stock', label:'Current' },
    { key:'price_per_unit', label:'Price/Unit' },
    { key:'velocity', label:'Velocity/d' },
    { key:'stock_days', label:'DOH' },
    { key:'stock_status', label:'Status' },
  ];

  return (
    <div className="space-y-3" data-testid="sku-deep-dive">
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-700">
          <p className="text-sm font-bold text-gray-800 dark:text-gray-200" style={{ fontFamily:"'Times New Roman',Times,serif" }}>
            SKU Deep Dive — {skuData?.total_skus || 0} Products
          </p>
          <input
            data-testid="sku-search"
            type="text"
            placeholder="Search SKU..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="text-xs border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-200 rounded-md px-3 py-1.5 outline-none focus:border-blue-400"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs" data-testid="sku-table">
            <thead>
              <tr className="bg-gray-50 dark:bg-gray-700/50 border-b border-gray-200 dark:border-gray-700">
                <th className="px-3 py-2.5 w-8" />
                {cols.map(c => (
                  <th key={c.key} onClick={() => handleSort(c.key)}
                    className="px-3 py-2.5 text-left font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider cursor-pointer hover:text-gray-800 dark:hover:text-gray-200 whitespace-nowrap select-none">
                    {c.label}<SortIcon col={c.key} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {skus.length === 0 ? (
                <tr><td colSpan={12} className="px-4 py-10 text-center text-gray-400 dark:text-gray-500">
                  <Package size={24} className="mx-auto mb-2 text-gray-300 dark:text-gray-600" strokeWidth={1} />
                  No SKU data available
                </td></tr>
              ) : skus.map((sku, i) => {
                const isExp = expanded === sku.sku_name;
                const daily = skuDaily?.skus?.[sku.sku_name]?.daily || [];
                return (
                  <>
                    <tr key={i} data-testid={`sku-row-${i}`}
                      className={`transition-colors ${isExp ? 'bg-blue-50/50 dark:bg-blue-900/10' : 'hover:bg-slate-50 dark:hover:bg-gray-700/50'}`}>
                      <td className="px-3 py-2 text-center">
                        <button onClick={() => setExpanded(isExp ? null : sku.sku_name)}
                          className="text-gray-400 dark:text-gray-500 hover:text-blue-600 transition-colors"
                          title="Expand daily breakdown">
                          {isExp ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>
                      </td>
                      <td className="px-3 py-2">
                        <p className="font-semibold text-gray-800 dark:text-gray-200 leading-tight">{sku.sku_name || '—'}</p>
                        {sku.category && <p className="text-gray-400 dark:text-gray-500 text-xs mt-0.5">{sku.category}</p>}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold text-blue-700 dark:text-blue-400 text-right">{fmt(sku.primary_qty)}</td>
                      <td className="px-3 py-2 font-mono text-gray-600 dark:text-gray-400 text-right">₹{fmt(sku.primary_value)}</td>
                      <td className="px-3 py-2 font-mono font-semibold text-emerald-700 dark:text-emerald-400 text-right">{fmt(sku.secondary_qty)}</td>
                      <td className="px-3 py-2 font-mono text-gray-600 dark:text-gray-400 text-right">₹{fmt(sku.secondary_value)}</td>
                      <td className="px-3 py-2 font-mono text-gray-600 dark:text-gray-400 text-right">{sku.opening_stock > 0 ? fmt(sku.opening_stock) : '—'}</td>
                      <td className="px-3 py-2 font-mono font-semibold text-gray-800 dark:text-gray-200 text-right">{fmt(sku.current_stock)}</td>
                      <td className="px-3 py-2 font-mono text-gray-500 dark:text-gray-400 text-right">₹{fmt(sku.price_per_unit, 2)}</td>
                      <td className="px-3 py-2 font-mono text-gray-600 dark:text-gray-400 text-right">{sku.velocity > 0 ? sku.velocity.toFixed(2) : '—'}</td>
                      <td className="px-3 py-2 font-mono text-right">
                        <span className={sku.stock_days < 10 ? 'text-red-600 dark:text-red-400 font-bold' : sku.stock_days > 45 ? 'text-violet-600 dark:text-violet-400 font-bold' : 'text-gray-700 dark:text-gray-300'}>
                          {sku.stock_days > 0 ? `${sku.stock_days.toFixed(1)}d` : '—'}
                        </span>
                      </td>
                      <td className="px-3 py-2"><StatusDot status={sku.stock_status} /></td>
                    </tr>
                    {isExp && (
                      <tr key={`${i}-exp`}>
                        <td colSpan={12} className="px-4 pb-4 bg-blue-50/30 dark:bg-blue-900/10">
                          <div className="border border-blue-100 dark:border-blue-800/50 rounded-md p-4 mt-1">
                            <p className="text-xs font-bold text-blue-700 dark:text-blue-400 mb-3" style={{ fontFamily:"'Times New Roman',Times,serif" }}>
                              Daily Breakdown — {sku.sku_name}
                            </p>
                            {loadingDaily ? (
                              <div className="h-32 skeleton rounded" />
                            ) : daily.length > 0 ? (
                              <>
                                <ResponsiveContainer width="100%" height={160}>
                                  <ComposedChart data={daily} margin={{ top:0, right:8, bottom:0, left:0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                                    <XAxis dataKey="date" tick={{ fontSize:9, fontFamily:'IBM Plex Mono' }} tickFormatter={v => v?.slice(5)} />
                                    <YAxis tick={{ fontSize:9, fontFamily:'IBM Plex Mono' }} />
                                    <Tooltip content={<CustomTooltip />} />
                                    <Legend iconSize={8} wrapperStyle={{ fontSize:10 }} />
                                    <Bar dataKey="primary_qty" name="Primary In" fill="#1D4ED8" opacity={0.8} radius={[2,2,0,0]} />
                                    <Bar dataKey="secondary_qty" name="Secondary Out" fill="#DC2626" opacity={0.75} radius={[2,2,0,0]} />
                                    <Line dataKey="running_balance" name="Running Balance" stroke="#7C3AED" strokeWidth={2} dot={{ r:3, fill:'#7C3AED' }} type="monotone" />
                                  </ComposedChart>
                                </ResponsiveContainer>
                                {/* Running balance table */}
                                <div className="mt-3 overflow-x-auto">
                                  <table className="w-full text-xs">
                                    <thead>
                                      <tr className="border-b border-blue-100 dark:border-blue-800/50">
                                        {['Date','Primary In','Primary ₹','Secondary Out','Secondary ₹','Balance'].map(h => (
                                          <th key={h} className="px-2 py-1.5 text-left font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{h}</th>
                                        ))}
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {daily.map((d, di) => (
                                        <tr key={di} className="border-b border-gray-100 dark:border-gray-700/50">
                                          <td className="px-2 py-1.5 font-mono text-gray-600 dark:text-gray-400">{d.date}</td>
                                          <td className="px-2 py-1.5 font-mono text-blue-600 dark:text-blue-400 font-semibold">{d.primary_qty > 0 ? `+${fmt(d.primary_qty)}` : '—'}</td>
                                          <td className="px-2 py-1.5 font-mono text-blue-500 dark:text-blue-500">{d.primary_value > 0 ? `₹${fmt(d.primary_value)}` : '—'}</td>
                                          <td className="px-2 py-1.5 font-mono text-red-600 dark:text-red-400 font-semibold">{d.secondary_qty > 0 ? `−${fmt(d.secondary_qty)}` : '—'}</td>
                                          <td className="px-2 py-1.5 font-mono text-red-500 dark:text-red-500">{d.secondary_value > 0 ? `₹${fmt(d.secondary_value)}` : '—'}</td>
                                          <td className="px-2 py-1.5 font-mono font-bold text-violet-700 dark:text-violet-400">{fmt(d.running_balance)}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </>
                            ) : (
                              <p className="text-gray-400 dark:text-gray-500 text-xs text-center py-4">No daily data available for this SKU</p>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ============================
// ORDER TIMELINE — Vertical Bi-Directional Flowchart
// ============================
function TimelineFlowchart({ timeline, loading }) {
  const [expandedDay, setExpandedDay] = useState(null);

  if (loading) return <div className="h-64 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md skeleton" />;

  const days = timeline?.days || [];

  if (days.length === 0) {
    return (
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md p-12 text-center" data-testid="timeline-empty">
        <Calendar size={32} className="mx-auto mb-3 text-gray-300 dark:text-gray-600" strokeWidth={1} />
        <p className="font-semibold text-gray-500 dark:text-gray-400">No timeline data</p>
        <p className="text-sm mt-1 text-gray-400 dark:text-gray-500">Upload Primary and/or Secondary files with date columns</p>
      </div>
    );
  }

  return (
    <div data-testid="order-timeline">
      {/* Summary bar */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md px-5 py-4 mb-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label:'Days with Data', val: timeline.total_days, color:'text-gray-800 dark:text-gray-200' },
          { label:'Total Primary Qty', val: fmt(timeline.total_primary_qty), color:'text-blue-700 dark:text-blue-400' },
          { label:'Total Secondary Qty', val: fmt(timeline.total_secondary_qty), color:'text-emerald-700 dark:text-emerald-400' },
          { label:'Primary Value', val: `₹${fmt(timeline.total_primary_value)}`, color:'text-indigo-700 dark:text-indigo-400' },
        ].map((s,i) => (
          <div key={i}>
            <p className="text-xs text-gray-400 dark:text-gray-500 uppercase tracking-wider">{s.label}</p>
            <p className={`text-xl font-black mt-0.5 ${s.color}`} style={{ fontFamily:"'Times New Roman',Times,serif" }}>{s.val}</p>
          </div>
        ))}
      </div>

      {/* Column headers */}
      <div className="grid grid-cols-11 gap-0 mb-2 px-1">
        <div className="col-span-4 text-center">
          <span className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider bg-blue-50 dark:bg-blue-900/20 px-3 py-1 rounded-full">
            Primary Inflow
          </span>
        </div>
        <div className="col-span-3 text-center">
          <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Date</span>
        </div>
        <div className="col-span-4 text-center">
          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider bg-emerald-50 dark:bg-emerald-900/20 px-3 py-1 rounded-full">
            Secondary Outflow
          </span>
        </div>
      </div>

      {/* Timeline items */}
      <div className="relative" data-testid="timeline-flowchart">
        {/* Vertical spine */}
        <div className="absolute left-1/2 top-0 bottom-0 w-px bg-gray-200 dark:bg-gray-700 -translate-x-1/2 z-0" />

        {days.map((day, i) => {
          const isExp = expandedDay === day.date;
          const hasPrimary = day.primary && (day.primary.total_qty > 0 || day.primary.total_value > 0);
          const hasSecondary = day.secondary && (day.secondary.total_qty > 0 || day.secondary.total_value > 0);

          return (
            <div key={i} className="relative grid grid-cols-11 gap-0 mb-3 items-center" data-testid={`timeline-day-${i}`}>
              {/* Primary side */}
              <div className="col-span-4 pr-4 flex justify-end">
                {hasPrimary ? (
                  <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-md p-3 max-w-xs w-full cursor-pointer hover:shadow-md transition-shadow"
                    onClick={() => setExpandedDay(isExp ? null : day.date)}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-blue-700 dark:text-blue-400">INFLOW</span>
                      <ArrowRight size={12} className="text-blue-400" />
                    </div>
                    <p className="font-mono font-bold text-blue-800 dark:text-blue-300 text-sm">{fmt(day.primary.total_qty)} units</p>
                    {day.primary.total_value > 0 && (
                      <p className="font-mono text-blue-600 dark:text-blue-400 text-xs mt-0.5">₹{fmt(day.primary.total_value)}</p>
                    )}
                    {day.primary.orders?.length > 0 && (
                      <p className="text-xs text-blue-400 dark:text-blue-500 mt-1">{day.primary.orders.length} order{day.primary.orders.length > 1 ? 's' : ''}</p>
                    )}
                  </div>
                ) : (
                  <div className="max-w-xs w-full" />
                )}
              </div>

              {/* Center date node */}
              <div className="col-span-3 flex flex-col items-center z-10">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center border-2 shadow-sm font-black text-xs
                  ${hasPrimary && hasSecondary
                    ? 'bg-purple-700 border-purple-700 text-white'
                    : hasPrimary
                      ? 'bg-blue-700 border-blue-700 text-white'
                      : hasSecondary
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-gray-200 dark:bg-gray-700 border-gray-300 dark:border-gray-600 text-gray-400'
                  }`}
                  style={{ fontFamily:"'Times New Roman',Times,serif" }}
                >
                  {day.date?.slice(8,10)}
                </div>
                <span className="text-xs font-mono text-gray-400 dark:text-gray-500 mt-1">{day.date?.slice(5,7)}/{day.date?.slice(0,4)}</span>
              </div>

              {/* Secondary side */}
              <div className="col-span-4 pl-4 flex justify-start">
                {hasSecondary ? (
                  <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-md p-3 max-w-xs w-full cursor-pointer hover:shadow-md transition-shadow"
                    onClick={() => setExpandedDay(isExp ? null : day.date)}>
                    <div className="flex items-center justify-between mb-1">
                      <ArrowRight size={12} className="text-emerald-400 rotate-180" />
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">OUTFLOW</span>
                    </div>
                    <p className="font-mono font-bold text-emerald-800 dark:text-emerald-300 text-sm">{fmt(day.secondary.total_qty)} units</p>
                    {day.secondary.total_value > 0 && (
                      <p className="font-mono text-emerald-600 dark:text-emerald-400 text-xs mt-0.5">₹{fmt(day.secondary.total_value)}</p>
                    )}
                    {day.secondary.skus?.length > 0 && (
                      <p className="text-xs text-emerald-400 dark:text-emerald-500 mt-1">{day.secondary.skus.length} SKU{day.secondary.skus.length > 1 ? 's' : ''}</p>
                    )}
                  </div>
                ) : (
                  <div className="max-w-xs w-full" />
                )}
              </div>

              {/* Expanded day detail */}
              {isExp && (
                <div className="col-span-11 mt-2 mb-1 grid grid-cols-2 gap-3">
                  {hasPrimary && day.primary.skus?.length > 0 && (
                    <div className="bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-800/50 rounded-md p-3">
                      <p className="text-xs font-bold text-blue-700 dark:text-blue-400 mb-2">Primary Products</p>
                      {day.primary.skus.map((s, si) => (
                        <div key={si} className="flex justify-between items-center py-0.5 border-b border-blue-100 dark:border-blue-800/30 last:border-0">
                          <span className="text-xs text-gray-700 dark:text-gray-300 truncate flex-1 pr-2">{s.sku}</span>
                          <span className="text-xs font-mono font-semibold text-blue-700 dark:text-blue-400">{fmt(s.qty)} u</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {hasSecondary && day.secondary.skus?.length > 0 && (
                    <div className="bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-100 dark:border-emerald-800/50 rounded-md p-3">
                      <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 mb-2">Secondary Sales</p>
                      {day.secondary.skus.map((s, si) => (
                        <div key={si} className="flex justify-between items-center py-0.5 border-b border-emerald-100 dark:border-emerald-800/30 last:border-0">
                          <span className="text-xs text-gray-700 dark:text-gray-300 truncate flex-1 pr-2">{s.sku}</span>
                          <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400">{fmt(s.qty)} u</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================
// AI RECOMMENDATION TAB
// ============================
function RecommendationTab({ rec, loading }) {
  if (loading) return <div className="h-64 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md skeleton" />;
  if (!rec) return null;

  const healthColors = {
    healthy:  { ring:'#059669', bg:'bg-emerald-50 dark:bg-emerald-900/20', text:'text-emerald-700 dark:text-emerald-400', border:'border-emerald-200 dark:border-emerald-700' },
    caution:  { ring:'#D97706', bg:'bg-amber-50 dark:bg-amber-900/20',   text:'text-amber-700 dark:text-amber-400',   border:'border-amber-200 dark:border-amber-700' },
    warning:  { ring:'#DC2626', bg:'bg-red-50 dark:bg-red-900/20',       text:'text-red-600 dark:text-red-400',       border:'border-red-200 dark:border-red-700' },
    critical: { ring:'#DC2626', bg:'bg-red-100 dark:bg-red-900/30',      text:'text-red-700 dark:text-red-400',       border:'border-red-300 dark:border-red-700' },
  };
  const hc = healthColors[rec.overall_health] || healthColors.caution;

  const priorityConfig = {
    critical: { bg:'bg-red-50 dark:bg-red-900/20',      text:'text-red-700 dark:text-red-400',     border:'border-red-200 dark:border-red-700',    label:'CRITICAL', dot:'bg-red-500' },
    high:     { bg:'bg-amber-50 dark:bg-amber-900/20',  text:'text-amber-700 dark:text-amber-400', border:'border-amber-200 dark:border-amber-700', label:'HIGH',     dot:'bg-amber-500' },
    medium:   { bg:'bg-blue-50 dark:bg-blue-900/20',    text:'text-blue-700 dark:text-blue-400',   border:'border-blue-200 dark:border-blue-700',   label:'MEDIUM',   dot:'bg-blue-500' },
    low:      { bg:'bg-slate-50 dark:bg-slate-800/50',  text:'text-slate-600 dark:text-slate-400', border:'border-slate-200 dark:border-slate-700', label:'LOW',      dot:'bg-slate-400' },
    positive: { bg:'bg-emerald-50 dark:bg-emerald-900/20', text:'text-emerald-700 dark:text-emerald-400', border:'border-emerald-200 dark:border-emerald-700', label:'POSITIVE', dot:'bg-emerald-500' },
  };

  const r_val = 42;
  const circ = 2 * Math.PI * r_val;
  const dash = circ * (rec.score / 100);

  const m = rec.metrics || {};

  return (
    <div className="space-y-4" data-testid="recommendation-section">
      {/* Health Score */}
      <div className={`bg-white dark:bg-gray-800 border ${hc.border} rounded-md p-6`}>
        <div className="flex flex-wrap items-start gap-8">
          <div className="flex-shrink-0">
            <svg width="104" height="104" viewBox="0 0 104 104">
              <circle cx="52" cy="52" r={r_val} fill="none" stroke="#f1f5f9" strokeWidth="9" />
              <circle cx="52" cy="52" r={r_val} fill="none" stroke={hc.ring}
                strokeWidth="9"
                strokeDasharray={`${dash} ${circ - dash}`}
                strokeDashoffset={circ / 4}
                strokeLinecap="round"
                className="score-ring" />
              <text x="52" y="48" textAnchor="middle" style={{ fontSize:22, fontFamily:"'Times New Roman',serif", fill:hc.ring, fontWeight:900 }}>{rec.score}</text>
              <text x="52" y="63" textAnchor="middle" style={{ fontSize:9, fontFamily:'IBM Plex Mono', fill:'#94a3b8' }}>/ 100</text>
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1">Distributor Health Score</p>
            <h3 className={`text-2xl font-black ${hc.text} mb-3`} style={{ fontFamily:"'Times New Roman',Times,serif" }}>{rec.health_label}</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-8 gap-y-2 text-xs">
              {[
                { label:'DOH', val:`${m.stock_days?.toFixed(1)}d` },
                { label:'Velocity', val:`${m.velocity?.toFixed(2)}/day` },
                { label:'Primary Qty', val:fmt(m.primary_qty) },
                { label:'Secondary Qty', val:fmt(m.secondary_qty) },
                { label:'Opening Stock', val:fmt(m.opening_stock) },
                { label:'Current Stock', val:fmt(m.current_stock) },
              ].map((item, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="text-gray-400 dark:text-gray-500">{item.label}:</span>
                  <strong className="text-gray-800 dark:text-gray-200 font-mono">{item.val}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Recommendations */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md p-5">
        <h3 className="text-sm font-bold text-gray-800 dark:text-gray-200 mb-4" style={{ fontFamily:"'Times New Roman',Times,serif" }}>
          Action Recommendations
        </h3>
        <div className="space-y-3">
          {(rec.recommendations || []).map((r, i) => {
            const pc = priorityConfig[r.priority] || priorityConfig.low;
            return (
              <div key={i} data-testid={`recommendation-${i}`} className={`border ${pc.border} ${pc.bg} rounded-md p-4`}>
                <div className="flex items-start gap-3">
                  <div className={`mt-1 w-2 h-2 rounded-full flex-shrink-0 ${pc.dot}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className={`text-xs font-black uppercase tracking-wider ${pc.text}`}>{pc.label}</span>
                      <span className="text-xs text-gray-400 dark:text-gray-500 capitalize bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded">{r.type}</span>
                    </div>
                    <p className={`text-sm font-semibold ${pc.text} mb-1.5`} style={{ fontFamily:"'Times New Roman',Times,serif" }}>{r.message}</p>
                    {r.action && (
                      <div className="flex items-start gap-1.5">
                        <ArrowRight size={12} className="text-gray-400 mt-0.5 flex-shrink-0" />
                        <p className="text-xs text-gray-600 dark:text-gray-400">{r.action}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Insights */}
      {(rec.insights || []).length > 0 && (
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md p-5">
          <h3 className="text-sm font-bold text-gray-800 dark:text-gray-200 mb-3" style={{ fontFamily:"'Times New Roman',Times,serif" }}>
            Data Insights
          </h3>
          <div className="space-y-2.5">
            {rec.insights.map((insight, i) => (
              <div key={i} className="flex items-start gap-2.5">
                <Info size={13} className="text-blue-400 dark:text-blue-500 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-gray-600 dark:text-gray-400">{insight}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================
// MAIN COMPONENT
// ============================
const TABS = [
  { id:'overview', label:'Overview', icon:Activity },
  { id:'sku', label:'SKU Deep Dive', icon:Package },
  { id:'timeline', label:'Order Timeline', icon:Calendar },
  { id:'recommendation', label:'AI Insights', icon:Target },
];

export default function DistributorDetail() {
  const { sessionId, distName } = useParams();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('overview');
  const [detail, setDetail] = useState(null);
  const [skuData, setSkuData] = useState(null);
  const [skuDaily, setSkuDaily] = useState(null);
  const [timeline, setTimeline] = useState(null);
  const [recommendation, setRecommendation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingSkuDaily, setLoadingSkuDaily] = useState(false);

  const decodedName = decodeURIComponent(distName || '');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const enc = encodeURIComponent(decodedName);
      const [d, s, t, r] = await Promise.all([
        axios.get(`${API}/session/${sessionId}/distributor/${enc}`),
        axios.get(`${API}/session/${sessionId}/distributor/${enc}/skus`),
        axios.get(`${API}/session/${sessionId}/distributor/${enc}/timeline`),
        axios.get(`${API}/session/${sessionId}/distributor/${enc}/recommendation`),
      ]);
      setDetail(d.data);
      setSkuData(s.data);
      setTimeline(t.data);
      setRecommendation(r.data);
    } catch (err) {
      if (err.response?.status === 404) {
        toast.error('Session expired. Please re-upload files.');
        navigate('/');
      } else {
        toast.error('Failed to load distributor data');
      }
    } finally {
      setLoading(false);
    }
  }, [sessionId, decodedName, navigate]);

  // Load SKU daily when SKU tab opens
  useEffect(() => {
    if (activeTab === 'sku' && !skuDaily && sessionId && decodedName) {
      setLoadingSkuDaily(true);
      axios.get(`${API}/session/${sessionId}/distributor/${encodeURIComponent(decodedName)}/sku-daily`)
        .then(r => setSkuDaily(r.data))
        .catch(e => console.warn('SKU daily fetch failed:', e))
        .finally(() => setLoadingSkuDaily(false));
    }
  }, [activeTab, skuDaily, sessionId, decodedName]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const info = detail?.info || {};
  const kpis = detail?.kpis || {};

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gray-950 transition-colors">
      <NavBar sessionId={sessionId} />
      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 py-6">
        {/* Header */}
        <div className="flex items-start gap-4 mb-5">
          <button data-testid="back-to-overview"
            onClick={() => navigate(`/dashboard/${sessionId}`)}
            className="flex items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 transition-colors mt-1">
            <ArrowLeft size={15} /> Overview
          </button>
          <div className="flex-1">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-black text-gray-900 dark:text-white" style={{ fontFamily:"'Times New Roman',Times,serif" }}>
                {loading ? '...' : decodedName}
              </h1>
              {!loading && kpis.stock_status && <StatusDot status={kpis.stock_status} />}
            </div>
            <div className="flex flex-wrap gap-3 mt-1 text-xs text-gray-400 dark:text-gray-500">
              {info.zone && <span>Zone: <strong className="text-gray-600 dark:text-gray-300">{info.zone}</strong></span>}
              {info.region && <span>Region: <strong className="text-gray-600 dark:text-gray-300">{info.region}</strong></span>}
              {info.super_stockist && <span>Super: <strong className="text-gray-600 dark:text-gray-300">{info.super_stockist}</strong></span>}
              {info.asm && <span>ASM: <strong className="text-gray-600 dark:text-gray-300">{info.asm}</strong></span>}
              {info.ase && <span>ASE: <strong className="text-gray-600 dark:text-gray-300">{info.ase}</strong></span>}
              {info.so && <span>SO: <strong className="text-gray-600 dark:text-gray-300">{info.so}</strong></span>}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-md mb-6 w-fit" data-testid="detail-tabs">
          {TABS.map(tab => {
            const Icon = tab.icon;
            return (
              <button key={tab.id} data-testid={`tab-${tab.id}`} onClick={() => setActiveTab(tab.id)}
                className={`tab-btn flex items-center gap-1.5 px-3 py-1.5 rounded text-sm font-medium
                  ${activeTab === tab.id
                    ? 'bg-white dark:bg-gray-700 text-blue-700 dark:text-blue-400 shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'}`}>
                <Icon size={13} strokeWidth={1.5} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div data-testid="tab-content">
          {activeTab === 'overview' && <OverviewTab detail={detail} loading={loading} />}
          {activeTab === 'sku' && <SKUTab skuData={skuData} skuDaily={skuDaily} loadingSkus={loading} loadingDaily={loadingSkuDaily} />}
          {activeTab === 'timeline' && <TimelineFlowchart timeline={timeline} loading={loading} />}
          {activeTab === 'recommendation' && <RecommendationTab rec={recommendation} loading={loading} />}
        </div>
      </div>
    </div>
  );
}
