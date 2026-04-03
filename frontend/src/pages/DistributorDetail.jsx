import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Package, TrendingUp, AlertTriangle,
  CheckCircle, ChevronDown, ChevronUp, Activity, BarChart2,
  Calendar, Zap, Target, Info, ArrowRight, TrendingDown
} from 'lucide-react';
import {
  ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend, BarChart, Cell, Area, AreaChart
} from 'recharts';
import axios from 'axios';
import { toast } from 'sonner';
import NavBar from '@/components/NavBar';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const CHART_COLORS = ['#2563eb','#059669','#d97706','#e11d48','#8b5cf6','#06b6d4','#f59e0b','#10b981','#ef4444','#a78bfa'];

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
  out_of_stock: { label:'Out of Stock', bg:'bg-red-100/70 dark:bg-red-500/15',     text:'text-red-700 dark:text-red-300',     dot:'bg-red-500' },
  critical:     { label:'Critical',     bg:'bg-red-50/70 dark:bg-red-500/10',       text:'text-red-600 dark:text-red-400',     dot:'bg-red-400' },
  low:          { label:'Low Stock',    bg:'bg-amber-50/70 dark:bg-amber-500/10',   text:'text-amber-700 dark:text-amber-400', dot:'bg-amber-400' },
  normal:       { label:'Healthy',      bg:'bg-emerald-50/70 dark:bg-emerald-500/10', text:'text-emerald-700 dark:text-emerald-400', dot:'bg-emerald-500' },
  high:         { label:'High Stock',   bg:'bg-blue-50/70 dark:bg-blue-500/10',     text:'text-blue-600 dark:text-blue-400',   dot:'bg-blue-400' },
  overstock:    { label:'Overstock',    bg:'bg-violet-50/70 dark:bg-violet-500/10', text:'text-violet-600 dark:text-violet-400', dot:'bg-violet-400' },
};

function StatusDot({ status }) {
  const sc = STATUS_CONFIG[status] || STATUS_CONFIG.normal;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold status-badge ${sc.bg} ${sc.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${sc.dot}`} />
      {sc.label}
    </span>
  );
}

function KPICard({ label, value, sub, icon: Icon, colorClass='text-blue-700 dark:text-blue-400', bgClass='bg-blue-100/60 dark:bg-blue-500/15', testId, delay='' }) {
  return (
    <div data-testid={testId} className={`glass-card rounded-2xl p-5 animate-fade-up ${delay} hover:-translate-y-0.5 hover:shadow-2xl transition-all duration-300`}>
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest">{label}</p>
        <div className={`w-7 h-7 rounded-xl ${bgClass} flex items-center justify-center`}>
          <Icon size={13} className={colorClass} strokeWidth={1.5} />
        </div>
      </div>
      <p className={`text-2xl font-black font-serif ${colorClass}`}>{value}</p>
      {sub && <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 font-mono">{sub}</p>}
    </div>
  );
}

function SkeletonBlock({ h='h-8', w='w-full' }) {
  return <div className={`${h} ${w} rounded-xl skeleton`} />;
}

function GlassTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass-card rounded-xl p-3 text-xs min-w-32 border border-white/40 dark:border-white/10">
      <p className="font-serif font-bold text-slate-700 dark:text-slate-200 mb-2">{label}</p>
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2 mt-1">
          <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: p.color }} />
          <span className="text-slate-500 dark:text-slate-400">{p.name}:</span>
          <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{fmt(p.value, 1)}</span>
        </div>
      ))}
    </div>
  );
}

// ── Horizontal Funnel / Stock Flow Chart ────────────────────────────────────
function StockFunnelChart({ flow }) {
  const stages = [
    { label:'Opening Stock',   sub:'Prev Month Closing', value: flow.opening || 0,      color:'#2563eb', prefix:'' },
    { label:'+ Primary In',    sub:'Current Period',     value: flow.primary_in || 0,   color:'#059669', prefix:'+' },
    { label:'− Secondary Out', sub:'Units Sold',         value: flow.secondary_out || 0, color:'#e11d48', prefix:'−' },
    { label:'= Current Stock', sub:'Balance in Hand',    value: flow.current || 0,      color:'#8b5cf6', prefix:'=' },
  ];
  const maxVal = Math.max(...stages.map(s => s.value), 1);

  return (
    <div className="space-y-4" data-testid="stock-funnel-chart">
      <h3 className="font-serif text-sm font-bold text-slate-800 dark:text-white">Stock Flow — Funnel View</h3>
      {stages.map((stage, i) => (
        <div key={i}>
          <div className="flex items-center justify-between mb-1.5">
            <div>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{stage.label}</span>
              <span className="text-xs text-slate-400 dark:text-slate-500 ml-2">{stage.sub}</span>
            </div>
            <span className="font-mono font-bold text-sm" style={{ color: stage.color }}>
              {stage.prefix}{fmt(stage.value)}
            </span>
          </div>
          <div className="relative h-7 bg-white/30 dark:bg-white/5 rounded-xl overflow-hidden">
            <div
              className="h-full rounded-xl funnel-bar flex items-center justify-end pr-2.5"
              style={{
                width: `${Math.max(2, (stage.value / maxVal) * 100)}%`,
                background: stage.color,
                opacity: 0.85,
              }}
            >
              {(stage.value / maxVal) > 0.18 && (
                <span className="text-white text-xs font-mono font-bold">{fmt(stage.value)}</span>
              )}
            </div>
          </div>
          {i < stages.length - 1 && (
            <div className="ml-3 mt-1.5 w-px h-2.5 bg-slate-300/60 dark:bg-slate-600/50" />
          )}
        </div>
      ))}
      <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
        {[
          { l:'Opening ₹',  v: flow.opening_value,  c:'text-blue-700 dark:text-blue-400' },
          { l:'Primary ₹',  v: flow.primary_value,  c:'text-emerald-700 dark:text-emerald-400' },
          { l:'Current ₹',  v: flow.current_value,  c:'text-violet-700 dark:text-violet-400' },
        ].map((item, i) => (
          <div key={i} className="bg-white/30 dark:bg-white/5 rounded-xl p-2.5 text-center border border-white/40 dark:border-white/8">
            <p className="text-slate-400 dark:text-slate-500 truncate mb-0.5">{item.l}</p>
            <p className={`font-mono font-bold ${item.c}`}>₹{fmt(item.v)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Overview Tab ──────────────────────────────────────────────────────────────
function OverviewTab({ detail, loading }) {
  if (loading) return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[1,2,3,4,5,6].map(i => <div key={i} className="glass-card rounded-2xl h-24 skeleton" />)}
      </div>
      <div className="glass-card rounded-2xl h-72 skeleton" />
    </div>
  );

  const kpis = detail?.kpis || {};
  const flow = detail?.stock_flow || {};
  const trend = detail?.daily_trend || [];
  const cats = detail?.category_breakdown || [];

  return (
    <div className="space-y-5">
      {/* KPI row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <KPICard label="Opening Stock"   value={fmt(kpis.opening_stock)}   sub={`₹${fmt(kpis.opening_value)}`}   icon={Package}     colorClass="text-slate-600 dark:text-slate-300"     bgClass="bg-slate-200/50 dark:bg-slate-700/40"       testId="dist-kpi-opening"   delay="stagger-1" />
        <KPICard label="Primary (MTD)"   value={fmt(kpis.primary_qty)}     sub={`₹${fmt(kpis.primary_value)}`}   icon={TrendingUp}  colorClass="text-blue-700 dark:text-blue-400"       bgClass="bg-blue-100/50 dark:bg-blue-500/15"         testId="dist-kpi-primary"   delay="stagger-2" />
        <KPICard label="Secondary (MTD)" value={fmt(kpis.secondary_qty)}   sub={`₹${fmt(kpis.secondary_value)}`} icon={BarChart2}   colorClass="text-emerald-700 dark:text-emerald-400" bgClass="bg-emerald-100/50 dark:bg-emerald-500/15"   testId="dist-kpi-secondary" delay="stagger-3" />
        <KPICard label="Current Stock"   value={fmt(kpis.current_stock)}   sub={`₹${fmt(kpis.current_value)}`}   icon={Activity}    colorClass="text-indigo-700 dark:text-indigo-400"   bgClass="bg-indigo-100/50 dark:bg-indigo-500/15"     testId="dist-kpi-current"   delay="stagger-4" />
        <KPICard label="Velocity /day"   value={kpis.velocity > 0 ? kpis.velocity.toFixed(2) : '—'} sub="Std Units" icon={Zap} colorClass="text-amber-700 dark:text-amber-400"     bgClass="bg-amber-100/50 dark:bg-amber-500/15"       testId="dist-kpi-velocity"  delay="stagger-5" />
        <KPICard label="DOH"             value={kpis.stock_days > 0 ? `${kpis.stock_days.toFixed(1)}d` : '—'} sub="Days on Hand" icon={Target} colorClass="text-rose-700 dark:text-rose-400" bgClass="bg-rose-100/50 dark:bg-rose-500/15" testId="dist-kpi-doh" delay="stagger-6" />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Daily Trend */}
        <div className="lg:col-span-2 glass-card rounded-2xl p-5 animate-fade-up stagger-2" data-testid="daily-trend-chart">
          <h3 className="font-serif text-sm font-bold text-slate-800 dark:text-white mb-4">
            Daily Primary vs Secondary — Units
          </h3>
          {trend.length > 0 ? (
            <ResponsiveContainer width="100%" height={230}>
              <ComposedChart data={trend} margin={{ top:0, right:8, bottom:0, left:0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis dataKey="date" tick={{ fontSize:10, fontFamily:'JetBrains Mono, monospace' }} tickFormatter={v => v?.slice(5)} />
                <YAxis tick={{ fontSize:10, fontFamily:'JetBrains Mono, monospace' }} />
                <Tooltip content={<GlassTooltip />} />
                <Legend iconSize={10} wrapperStyle={{ fontSize:11 }} />
                <Bar dataKey="primary_qty" name="Primary Qty" fill="#2563eb" opacity={0.85} radius={[3,3,0,0]} />
                <Line dataKey="secondary_qty" name="Secondary Qty" stroke="#059669" strokeWidth={2.5} dot={{ r:3, fill:'#059669' }} type="monotone" />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-48 flex flex-col items-center justify-center text-slate-300 dark:text-slate-600">
              <Calendar size={28} className="mb-2" strokeWidth={1} />
              <p className="text-sm text-slate-400 dark:text-slate-500">No date-wise data available</p>
              <p className="text-xs text-slate-300 dark:text-slate-600 mt-1">Date column may be missing in uploaded files</p>
            </div>
          )}
        </div>

        {/* Stock Funnel */}
        <div className="glass-card rounded-2xl p-5 animate-fade-up stagger-3" data-testid="stock-funnel">
          <StockFunnelChart flow={flow} />
        </div>
      </div>

      {/* Category breakdown */}
      {cats.length > 0 && (
        <div className="glass-card rounded-2xl p-5 animate-fade-up stagger-3" data-testid="category-chart">
          <h3 className="font-serif text-sm font-bold text-slate-800 dark:text-white mb-4">
            Category Breakdown — Primary Units
          </h3>
          <ResponsiveContainer width="100%" height={Math.max(200, cats.length * 38)}>
            <BarChart data={cats} layout="vertical" margin={{ top:0, right:60, bottom:0, left:100 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" horizontal={false} />
              <XAxis type="number" tick={{ fontSize:10, fontFamily:'JetBrains Mono, monospace' }} />
              <YAxis dataKey="name" type="category" tick={{ fontSize:10, fontFamily:'JetBrains Mono, monospace' }} width={98} />
              <Tooltip content={<GlassTooltip />} />
              <Bar dataKey="value" name="Qty" radius={[0,5,5,0]}>
                {cats.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

// ── SKU Deep Dive Tab ─────────────────────────────────────────────────────────
function SKUTab({ skuData, skuDaily, loadingSkus, loadingDaily }) {
  const [sortCol, setSortCol] = useState('primary_qty');
  const [sortDir, setSortDir] = useState('desc');
  const [search, setSearch]   = useState('');
  const [expanded, setExpanded] = useState(null);

  if (loadingSkus) return <div className="glass-card rounded-2xl h-64 skeleton" />;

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
    ? <span className="text-blue-500 ml-1">{sortDir === 'asc' ? '↑' : '↓'}</span>
    : <span className="text-slate-300 dark:text-slate-600 ml-1">↕</span>;

  const cols = [
    { key:'sku_name',       label:'SKU / Product' },
    { key:'primary_qty',    label:'Primary MTD' },
    { key:'primary_value',  label:'Primary ₹' },
    { key:'secondary_qty',  label:'Secondary Sold' },
    { key:'secondary_value',label:'Secondary ₹' },
    { key:'opening_stock',  label:'Opening' },
    { key:'current_stock',  label:'Current' },
    { key:'price_per_unit', label:'Price/Unit' },
    { key:'velocity',       label:'Velocity/d' },
    { key:'stock_days',     label:'DOH' },
    { key:'stock_status',   label:'Status' },
  ];

  return (
    <div className="space-y-3 animate-fade-up" data-testid="sku-deep-dive">
      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/30 dark:border-white/8">
          <p className="font-serif text-sm font-bold text-slate-800 dark:text-white">
            SKU Deep Dive — <span className="text-blue-600 dark:text-blue-400">{skuData?.total_skus || 0}</span> Products
          </p>
          <input
            data-testid="sku-search"
            type="text"
            placeholder="Search SKU..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="text-xs bg-white/40 dark:bg-white/8 border border-white/40 dark:border-white/10 text-slate-800 dark:text-slate-200 rounded-xl px-3 py-1.5 outline-none focus:ring-1 focus:ring-blue-400/50 backdrop-blur-sm transition-all"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs" data-testid="sku-table">
            <thead>
              <tr className="bg-white/20 dark:bg-white/5 border-b border-white/20 dark:border-white/5">
                <th className="px-3 py-3 w-8" />
                {cols.map(c => (
                  <th key={c.key} onClick={() => handleSort(c.key)}
                    className="px-3 py-3 text-left font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider cursor-pointer hover:text-slate-900 dark:hover:text-white whitespace-nowrap select-none transition-colors">
                    {c.label}<SortIcon col={c.key} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/15 dark:divide-white/5">
              {skus.length === 0 ? (
                <tr><td colSpan={12} className="px-4 py-12 text-center text-slate-400 dark:text-slate-500">
                  <Package size={24} className="mx-auto mb-2 opacity-40" strokeWidth={1} />
                  <p>No SKU data available</p>
                </td></tr>
              ) : skus.map((sku, i) => {
                const isExp = expanded === sku.sku_name;
                const daily = skuDaily?.skus?.[sku.sku_name]?.daily || [];
                const rowKey = sku.sku_name || `sku-${i}`;
                return (
                  <React.Fragment key={rowKey}>
                    <tr data-testid={`sku-row-${i}`}
                      className={`transition-colors ${isExp ? 'bg-blue-50/30 dark:bg-blue-500/10' : 'hover:bg-white/20 dark:hover:bg-white/5'}`}>
                      <td className="px-3 py-2.5 text-center">
                        <button onClick={() => setExpanded(isExp ? null : sku.sku_name)}
                          className="text-slate-400 dark:text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                          title="Expand daily breakdown">
                          {isExp ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-bold text-slate-800 dark:text-slate-200 leading-tight">{sku.sku_name || '—'}</p>
                        {sku.category && <p className="text-slate-400 dark:text-slate-500 text-xs mt-0.5">{sku.category}</p>}
                      </td>
                      <td className="px-3 py-2.5 font-mono font-bold text-blue-700 dark:text-blue-400 text-right">{fmt(sku.primary_qty)}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-500 dark:text-slate-400 text-right">₹{fmt(sku.primary_value)}</td>
                      <td className="px-3 py-2.5 font-mono font-bold text-emerald-700 dark:text-emerald-400 text-right">{fmt(sku.secondary_qty)}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-500 dark:text-slate-400 text-right">₹{fmt(sku.secondary_value)}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-500 dark:text-slate-400 text-right">{sku.opening_stock > 0 ? fmt(sku.opening_stock) : '—'}</td>
                      <td className="px-3 py-2.5 font-mono font-bold text-slate-800 dark:text-slate-200 text-right">{fmt(sku.current_stock)}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-400 dark:text-slate-500 text-right">₹{fmt(sku.price_per_unit, 2)}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-500 dark:text-slate-400 text-right">{sku.velocity > 0 ? sku.velocity.toFixed(2) : '—'}</td>
                      <td className="px-3 py-2.5 font-mono text-right">
                        <span className={sku.stock_days < 10 ? 'text-rose-600 dark:text-rose-400 font-bold' : sku.stock_days > 45 ? 'text-violet-600 dark:text-violet-400 font-bold' : 'text-slate-600 dark:text-slate-400'}>
                          {sku.stock_days > 0 ? `${sku.stock_days.toFixed(1)}d` : '—'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5"><StatusDot status={sku.stock_status} /></td>
                    </tr>
                    {isExp && (
                      <tr>
                        <td colSpan={12} className="px-5 pb-5 bg-blue-50/20 dark:bg-blue-500/5">
                          <div className="glass-card rounded-xl p-4 mt-2 border border-blue-100/50 dark:border-blue-500/15">
                            <p className="font-serif text-xs font-bold text-blue-700 dark:text-blue-400 mb-3">
                              Daily Breakdown — {sku.sku_name}
                            </p>
                            {loadingDaily ? (
                              <div className="h-36 rounded-xl skeleton" />
                            ) : daily.length > 0 ? (
                              <>
                                {/* Opening stock line */}
                                {skuDaily?.skus?.[sku.sku_name]?.opening_stock > 0 && (
                                  <div className="mb-3 flex items-center gap-2 px-2 py-2 bg-slate-100/60 dark:bg-white/5 rounded-lg border border-slate-200/60 dark:border-white/8">
                                    <span className="text-xs text-slate-500 dark:text-slate-400">Opening Stock (Prev Month Closing):</span>
                                    <span className="font-mono font-bold text-indigo-700 dark:text-indigo-400">
                                      {fmt(skuDaily.skus[sku.sku_name].opening_stock)} units
                                    </span>
                                  </div>
                                )}
                                <ResponsiveContainer width="100%" height={168}>
                                  <ComposedChart data={daily} margin={{ top:0, right:8, bottom:0, left:0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                                    <XAxis dataKey="date" tick={{ fontSize:9, fontFamily:'JetBrains Mono, monospace' }} tickFormatter={v => v?.slice(5)} />
                                    <YAxis tick={{ fontSize:9, fontFamily:'JetBrains Mono, monospace' }} />
                                    <Tooltip content={<GlassTooltip />} />
                                    <Legend iconSize={8} wrapperStyle={{ fontSize:10 }} />
                                    <Bar dataKey="primary_qty"    name="Primary In"     fill="#2563eb" opacity={0.8}  radius={[2,2,0,0]} />
                                    <Bar dataKey="secondary_qty"  name="Secondary Out"  fill="#e11d48" opacity={0.75} radius={[2,2,0,0]} />
                                    <Line dataKey="current_stock" name="Current Stock Qty" stroke="#8b5cf6" strokeWidth={2} dot={{ r:3, fill:'#8b5cf6' }} type="monotone" />
                                  </ComposedChart>
                                </ResponsiveContainer>
                                {/* Running balance table */}
                                <div className="mt-4 overflow-x-auto">
                                  <table className="w-full text-xs">
                                    <thead>
                                      <tr className="border-b border-blue-100/60 dark:border-blue-500/15">
                                        {['Date','Primary In','Primary ₹','Secondary Out','Secondary ₹','Current Stock Qty'].map(h => (
                                          <th key={h} className="px-2.5 py-2 text-left font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{h}</th>
                                        ))}
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {daily.map((d, di) => (
                                        <tr key={di} className="border-b border-white/20 dark:border-white/5 hover:bg-white/20 dark:hover:bg-white/5 transition-colors">
                                          <td className="px-2.5 py-2 font-mono text-slate-600 dark:text-slate-400">{d.date}</td>
                                          <td className="px-2.5 py-2 font-mono text-blue-600 dark:text-blue-400 font-bold">{d.primary_qty > 0 ? `+${fmt(d.primary_qty)}` : '—'}</td>
                                          <td className="px-2.5 py-2 font-mono text-blue-400 dark:text-blue-500">{d.primary_value > 0 ? `₹${fmt(d.primary_value)}` : '—'}</td>
                                          <td className="px-2.5 py-2 font-mono text-rose-600 dark:text-rose-400 font-bold">{d.secondary_qty > 0 ? `−${fmt(d.secondary_qty)}` : '—'}</td>
                                          <td className="px-2.5 py-2 font-mono text-rose-400 dark:text-rose-500">{d.secondary_value > 0 ? `₹${fmt(d.secondary_value)}` : '—'}</td>
                                          <td className="px-2.5 py-2 font-mono font-black text-violet-700 dark:text-violet-400">{fmt(d.current_stock)}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </>
                            ) : (
                              <p className="text-slate-400 dark:text-slate-500 text-xs text-center py-5">No daily data available for this SKU</p>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── Order Timeline — Vertical Bi-Directional Flowchart ────────────────────────
function TimelineFlowchart({ timeline, loading }) {
  const [expandedDay, setExpandedDay] = useState(null);

  if (loading) return <div className="glass-card rounded-2xl h-64 skeleton" />;

  const days = timeline?.days || [];

  if (days.length === 0) {
    return (
      <div className="glass-card rounded-2xl p-14 text-center animate-fade-up" data-testid="timeline-empty">
        <Calendar size={36} className="mx-auto mb-3 text-slate-300 dark:text-slate-600" strokeWidth={1} />
        <p className="font-serif font-bold text-slate-500 dark:text-slate-400 text-base">No timeline data</p>
        <p className="text-sm mt-1 text-slate-400 dark:text-slate-500">Upload Primary and/or Secondary files with date columns</p>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fade-up" data-testid="order-timeline">
      {/* Summary */}
      <div className="glass-card rounded-2xl px-6 py-5 grid grid-cols-2 sm:grid-cols-4 gap-5">
        {[
          { l:'Days with Data',     v: timeline.total_days,                         c:'text-slate-800 dark:text-slate-200' },
          { l:'Total Primary Qty',  v: fmt(timeline.total_primary_qty),              c:'text-blue-700 dark:text-blue-400' },
          { l:'Total Secondary Qty',v: fmt(timeline.total_secondary_qty),            c:'text-emerald-700 dark:text-emerald-400' },
          { l:'Primary Value',      v: `₹${fmt(timeline.total_primary_value)}`,      c:'text-indigo-700 dark:text-indigo-400' },
        ].map((s, i) => (
          <div key={i}>
            <p className="text-xs text-slate-400 dark:text-slate-500 uppercase tracking-wider">{s.l}</p>
            <p className={`font-serif text-2xl font-black mt-0.5 ${s.c}`}>{s.v}</p>
          </div>
        ))}
      </div>

      {/* Column headers */}
      <div className="grid grid-cols-11 gap-0 px-1">
        <div className="col-span-4 flex justify-end pr-4">
          <span className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider bg-blue-50/60 dark:bg-blue-500/10 border border-blue-200/50 dark:border-blue-500/20 px-3 py-1 rounded-full backdrop-blur-sm">
            Primary Inflow
          </span>
        </div>
        <div className="col-span-3 flex justify-center">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Date</span>
        </div>
        <div className="col-span-4 flex justify-start pl-4">
          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider bg-emerald-50/60 dark:bg-emerald-500/10 border border-emerald-200/50 dark:border-emerald-500/20 px-3 py-1 rounded-full backdrop-blur-sm">
            Secondary Outflow
          </span>
        </div>
      </div>

      {/* Timeline */}
      <div className="relative" data-testid="timeline-flowchart">
        {/* Spine */}
        <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/40 dark:bg-white/10 -translate-x-1/2 z-0" />

        {days.map((day, i) => {
          const isExp       = expandedDay === day.date;
          const hasPrimary   = day.primary   && (day.primary.total_qty > 0   || day.primary.total_value > 0);
          const hasSecondary = day.secondary && (day.secondary.total_qty > 0 || day.secondary.total_value > 0);

          return (
            <div key={i} data-testid={`timeline-day-${i}`}>
              <div className="relative grid grid-cols-11 gap-0 mb-4 items-center">
                {/* Primary side */}
                <div className="col-span-4 pr-4 flex justify-end">
                  {hasPrimary ? (
                    <div
                      className="glass-card rounded-xl p-3 max-w-xs w-full cursor-pointer hover:shadow-2xl transition-all duration-300 hover:-translate-y-0.5 border-blue-200/40 dark:border-blue-500/15"
                      onClick={() => setExpandedDay(isExp ? null : day.date)}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-blue-700 dark:text-blue-400 uppercase tracking-wider">INFLOW</span>
                        <ArrowRight size={11} className="text-blue-400" />
                      </div>
                      <p className="font-mono font-bold text-slate-800 dark:text-slate-200 text-sm">{fmt(day.primary.total_qty)} units</p>
                      {day.primary.total_value > 0 && (
                        <p className="font-mono text-blue-600 dark:text-blue-400 text-xs mt-0.5">₹{fmt(day.primary.total_value)}</p>
                      )}
                      {day.primary.orders?.length > 0 && (
                        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{day.primary.orders.length} order{day.primary.orders.length > 1 ? 's' : ''}</p>
                      )}
                    </div>
                  ) : <div className="max-w-xs w-full" />}
                </div>

                {/* Date node */}
                <div className="col-span-3 flex flex-col items-center z-10">
                  <div
                    className={`timeline-node w-11 h-11 rounded-full flex items-center justify-center border-2 font-black text-xs shadow-lg font-serif
                      ${hasPrimary && hasSecondary
                        ? 'bg-violet-600 border-violet-600 text-white shadow-violet-500/30'
                        : hasPrimary
                          ? 'bg-blue-600 border-blue-600 text-white shadow-blue-500/30'
                          : hasSecondary
                            ? 'bg-emerald-600 border-emerald-600 text-white shadow-emerald-500/30'
                            : 'bg-white/40 dark:bg-white/10 border-white/50 dark:border-white/15 text-slate-400 dark:text-slate-500'
                      }`}
                  >
                    {day.date?.slice(8,10)}
                  </div>
                  <span className="text-xs font-mono text-slate-400 dark:text-slate-500 mt-1">{day.date?.slice(5,7)}/{day.date?.slice(0,4)}</span>
                </div>

                {/* Secondary side */}
                <div className="col-span-4 pl-4 flex justify-start">
                  {hasSecondary ? (
                    <div
                      className="glass-card rounded-xl p-3 max-w-xs w-full cursor-pointer hover:shadow-2xl transition-all duration-300 hover:-translate-y-0.5 border-emerald-200/40 dark:border-emerald-500/15"
                      onClick={() => setExpandedDay(isExp ? null : day.date)}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <ArrowRight size={11} className="text-emerald-400 rotate-180" />
                        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">OUTFLOW</span>
                      </div>
                      <p className="font-mono font-bold text-slate-800 dark:text-slate-200 text-sm">{fmt(day.secondary.total_qty)} units</p>
                      {day.secondary.total_value > 0 && (
                        <p className="font-mono text-emerald-600 dark:text-emerald-400 text-xs mt-0.5">₹{fmt(day.secondary.total_value)}</p>
                      )}
                      {day.secondary.skus?.length > 0 && (
                        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{day.secondary.skus.length} SKU{day.secondary.skus.length > 1 ? 's' : ''}</p>
                      )}
                    </div>
                  ) : <div className="max-w-xs w-full" />}
                </div>
              </div>

              {/* Expanded day detail */}
              {isExp && (
                <div className="mb-4 grid grid-cols-2 gap-3 px-4">
                  {hasPrimary && day.primary.skus?.length > 0 && (
                    <div className="glass-card rounded-xl p-3 border border-blue-100/50 dark:border-blue-500/15">
                      <p className="text-xs font-bold text-blue-700 dark:text-blue-400 mb-2.5 font-serif">Primary Products</p>
                      {day.primary.skus.map((s, si) => (
                        <div key={si} className="flex justify-between py-1 border-b border-blue-100/40 dark:border-blue-500/10 last:border-0">
                          <span className="text-xs text-slate-700 dark:text-slate-300 truncate flex-1 pr-2">{s.sku}</span>
                          <span className="text-xs font-mono font-semibold text-blue-700 dark:text-blue-400">{fmt(s.qty)} u</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {hasSecondary && day.secondary.skus?.length > 0 && (
                    <div className="glass-card rounded-xl p-3 border border-emerald-100/50 dark:border-emerald-500/15">
                      <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 mb-2.5 font-serif">Secondary Sales</p>
                      {day.secondary.skus.map((s, si) => (
                        <div key={si} className="flex justify-between py-1 border-b border-emerald-100/40 dark:border-emerald-500/10 last:border-0">
                          <span className="text-xs text-slate-700 dark:text-slate-300 truncate flex-1 pr-2">{s.sku}</span>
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

// ── AI Insights Tab ───────────────────────────────────────────────────────────
function RecommendationTab({ rec, loading }) {
  if (loading) return <div className="glass-card rounded-2xl h-64 skeleton" />;
  if (!rec)    return null;

  const healthColors = {
    healthy:  { ring:'#059669', border:'border-emerald-200/50 dark:border-emerald-500/20', text:'text-emerald-700 dark:text-emerald-400', bg:'bg-emerald-50/60 dark:bg-emerald-500/10' },
    caution:  { ring:'#d97706', border:'border-amber-200/50 dark:border-amber-500/20',     text:'text-amber-700 dark:text-amber-400',     bg:'bg-amber-50/60 dark:bg-amber-500/10' },
    warning:  { ring:'#e11d48', border:'border-rose-200/50 dark:border-rose-500/20',       text:'text-rose-600 dark:text-rose-400',       bg:'bg-rose-50/60 dark:bg-rose-500/10' },
    critical: { ring:'#e11d48', border:'border-rose-300/50 dark:border-rose-500/25',       text:'text-rose-700 dark:text-rose-400',       bg:'bg-rose-100/60 dark:bg-rose-500/15' },
  };
  const hc = healthColors[rec.overall_health] || healthColors.caution;

  const priorityConfig = {
    critical: { bg:'bg-red-50/70 dark:bg-red-500/10',     text:'text-red-700 dark:text-red-300',      border:'border-red-100/60 dark:border-red-500/15',    label:'CRITICAL', dot:'bg-red-500' },
    high:     { bg:'bg-amber-50/70 dark:bg-amber-500/10', text:'text-amber-700 dark:text-amber-300',  border:'border-amber-100/60 dark:border-amber-500/15', label:'HIGH',     dot:'bg-amber-500' },
    medium:   { bg:'bg-blue-50/70 dark:bg-blue-500/10',   text:'text-blue-700 dark:text-blue-300',    border:'border-blue-100/60 dark:border-blue-500/15',   label:'MEDIUM',   dot:'bg-blue-500' },
    low:      { bg:'bg-white/50 dark:bg-white/5',          text:'text-slate-600 dark:text-slate-400', border:'border-white/40 dark:border-white/10',          label:'LOW',      dot:'bg-slate-400' },
    positive: { bg:'bg-emerald-50/70 dark:bg-emerald-500/10', text:'text-emerald-700 dark:text-emerald-300', border:'border-emerald-100/60 dark:border-emerald-500/15', label:'POSITIVE', dot:'bg-emerald-500' },
  };

  const r_val = 42;
  const circ  = 2 * Math.PI * r_val;
  const dash  = circ * (rec.score / 100);
  const m     = rec.metrics || {};

  return (
    <div className="space-y-5 animate-fade-up" data-testid="recommendation-section">
      {/* Health score card */}
      <div className={`glass-card rounded-2xl p-6 ${hc.border}`}>
        <div className="flex flex-wrap items-start gap-8">
          <div className="flex-shrink-0">
            <svg width="110" height="110" viewBox="0 0 110 110">
              <circle cx="55" cy="55" r={r_val} fill="none" stroke="rgba(148,163,184,0.2)" strokeWidth="9" />
              <circle cx="55" cy="55" r={r_val} fill="none" stroke={hc.ring}
                strokeWidth="9"
                strokeDasharray={`${dash} ${circ - dash}`}
                strokeDashoffset={circ / 4}
                strokeLinecap="round"
                className="score-ring" />
              <text x="55" y="50" textAnchor="middle" style={{ fontSize:24, fontFamily:'Times New Roman, serif', fill:hc.ring, fontWeight:900 }}>{rec.score}</text>
              <text x="55" y="65" textAnchor="middle" style={{ fontSize:10, fontFamily:'JetBrains Mono, monospace', fill:'#94a3b8' }}>/ 100</text>
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1">Distributor Health Score</p>
            <h3 className={`font-serif text-2xl font-black ${hc.text} mb-4`}>{rec.health_label}</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-8 gap-y-2 text-xs">
              {[
                { label:'DOH',           val:`${m.stock_days?.toFixed(1)}d` },
                { label:'Velocity',      val:`${m.velocity?.toFixed(2)}/day` },
                { label:'Primary Qty',   val:fmt(m.primary_qty) },
                { label:'Secondary Qty', val:fmt(m.secondary_qty) },
                { label:'Opening',       val:fmt(m.opening_stock) },
                { label:'Current',       val:fmt(m.current_stock) },
              ].map((item, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="text-slate-400 dark:text-slate-500">{item.label}:</span>
                  <strong className="text-slate-800 dark:text-slate-200 font-mono">{item.val}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Recommendations */}
      <div className="glass-card rounded-2xl p-5">
        <h3 className="font-serif text-sm font-bold text-slate-800 dark:text-white mb-4">Action Recommendations</h3>
        <div className="space-y-3">
          {(rec.recommendations || []).map((r, i) => {
            const pc = priorityConfig[r.priority] || priorityConfig.low;
            return (
              <div key={i} data-testid={`recommendation-${i}`}
                className={`border ${pc.border} ${pc.bg} rounded-xl p-4 backdrop-blur-sm transition-all duration-200 hover:shadow-md`}>
                <div className="flex items-start gap-3">
                  <div className={`mt-1 w-2 h-2 rounded-full flex-shrink-0 ${pc.dot}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className={`text-xs font-black uppercase tracking-wider ${pc.text}`}>{pc.label}</span>
                      <span className="text-xs text-slate-400 dark:text-slate-500 capitalize bg-white/40 dark:bg-white/8 px-1.5 py-0.5 rounded-lg">{r.type}</span>
                    </div>
                    <p className={`font-serif text-sm font-semibold ${pc.text} mb-1.5`}>{r.message}</p>
                    {r.action && (
                      <div className="flex items-start gap-1.5">
                        <ArrowRight size={11} className="text-slate-400 mt-0.5 flex-shrink-0" />
                        <p className="text-xs text-slate-600 dark:text-slate-400">{r.action}</p>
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
        <div className="glass-card rounded-2xl p-5">
          <h3 className="font-serif text-sm font-bold text-slate-800 dark:text-white mb-3">Data Insights</h3>
          <div className="space-y-3">
            {rec.insights.map((insight, i) => (
              <div key={i} className="flex items-start gap-2.5 p-3 bg-white/30 dark:bg-white/5 rounded-xl border border-white/30 dark:border-white/8 backdrop-blur-sm">
                <Info size={13} className="text-blue-500 dark:text-blue-400 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-slate-700 dark:text-slate-300">{insight}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
const TABS = [
  { id:'overview',       label:'Overview',       icon: Activity  },
  { id:'sku',            label:'SKU Deep Dive',  icon: Package   },
  { id:'timeline',       label:'Order Timeline', icon: Calendar  },
  { id:'recommendation', label:'AI Insights',    icon: Target    },
];

export default function DistributorDetail() {
  const { sessionId, distName } = useParams();
  const navigate                = useNavigate();
  const [activeTab, setActiveTab]         = useState('overview');
  const [detail, setDetail]               = useState(null);
  const [skuData, setSkuData]             = useState(null);
  const [skuDaily, setSkuDaily]           = useState(null);
  const [timeline, setTimeline]           = useState(null);
  const [recommendation, setRecommendation] = useState(null);
  const [loading, setLoading]             = useState(true);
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
    <div className="min-h-screen transition-colors">
      <NavBar sessionId={sessionId} />

      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 py-6">

        {/* Header */}
        <div className="flex items-start gap-4 mb-6 animate-fade-up">
          <button
            data-testid="back-to-overview"
            onClick={() => navigate(`/dashboard/${sessionId}`)}
            className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors mt-1.5 glass-card px-3 py-1.5 rounded-xl hover:shadow-md"
          >
            <ArrowLeft size={14} /> Overview
          </button>
          <div className="flex-1">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="font-serif text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                {loading ? <span className="inline-block w-48 h-8 rounded-xl skeleton" /> : decodedName}
              </h1>
              {!loading && kpis.stock_status && <StatusDot status={kpis.stock_status} />}
            </div>
            <div className="flex flex-wrap gap-3 mt-1.5 text-xs text-slate-400 dark:text-slate-500">
              {info.zone           && <span>Zone: <strong className="text-slate-700 dark:text-slate-300">{info.zone}</strong></span>}
              {info.region         && <span>Region: <strong className="text-slate-700 dark:text-slate-300">{info.region}</strong></span>}
              {info.super_stockist && <span>Super: <strong className="text-slate-700 dark:text-slate-300">{info.super_stockist}</strong></span>}
              {info.asm            && <span>ASM: <strong className="text-slate-700 dark:text-slate-300">{info.asm}</strong></span>}
              {info.ase            && <span>ASE: <strong className="text-slate-700 dark:text-slate-300">{info.ase}</strong></span>}
              {info.so             && <span>SO: <strong className="text-slate-700 dark:text-slate-300">{info.so}</strong></span>}
            </div>
          </div>
        </div>

        {/* Tabs (glass pill) */}
        <div
          className="flex items-center gap-1 bg-white/30 dark:bg-white/5 backdrop-blur-md border border-white/40 dark:border-white/10 p-1 rounded-full mb-6 w-fit shadow-lg animate-fade-up stagger-1"
          data-testid="detail-tabs"
        >
          {TABS.map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                data-testid={`tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`tab-btn flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-semibold transition-all duration-200
                  ${activeTab === tab.id
                    ? 'bg-white dark:bg-white/15 text-blue-700 dark:text-blue-400 shadow-md'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white/30 dark:hover:bg-white/8'
                  }`}
              >
                <Icon size={13} strokeWidth={1.5} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div data-testid="tab-content">
          {activeTab === 'overview'        && <OverviewTab detail={detail} loading={loading} />}
          {activeTab === 'sku'             && <SKUTab skuData={skuData} skuDaily={skuDaily} loadingSkus={loading} loadingDaily={loadingSkuDaily} />}
          {activeTab === 'timeline'        && <TimelineFlowchart timeline={timeline} loading={loading} />}
          {activeTab === 'recommendation'  && <RecommendationTab rec={recommendation} loading={loading} />}
        </div>
      </div>
    </div>
  );
}
