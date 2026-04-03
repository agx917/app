import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Package, TrendingUp, TrendingDown, AlertTriangle,
  CheckCircle, ChevronDown, ChevronUp, Activity, BarChart2,
  Calendar, ShoppingCart, Zap, Clock, Target, Info
} from 'lucide-react';
import {
  ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend, BarChart, PieChart, Pie, Cell,
  AreaChart, Area
} from 'recharts';
import axios from 'axios';
import { toast } from 'sonner';
import NavBar from '@/components/NavBar';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const CHART_COLORS = ['#1D4ED8', '#059669', '#D97706', '#DC2626', '#4B5563', '#8B5CF6', '#06B6D4', '#F59E0B', '#10B981', '#EF4444'];

const fmt = (n, decimals = 0) => {
  if (n === undefined || n === null || n === '' || n === 0) return '0';
  const num = Number(n);
  if (isNaN(num)) return '—';
  if (Math.abs(num) >= 100000) return (num / 100000).toFixed(1) + 'L';
  if (Math.abs(num) >= 1000) return (num / 1000).toFixed(1) + 'K';
  return num.toFixed(decimals);
};

const STATUS_CONFIG = {
  out_of_stock: { label: 'Out of Stock', bg: 'bg-red-100', text: 'text-red-700', border: 'border-red-200' },
  critical:     { label: 'Critical',     bg: 'bg-red-50',  text: 'text-red-600',  border: 'border-red-100' },
  low:          { label: 'Low Stock',    bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-100' },
  normal:       { label: 'Healthy',      bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-100' },
  high:         { label: 'High Stock',   bg: 'bg-blue-50', text: 'text-blue-600', border: 'border-blue-100' },
  overstock:    { label: 'Overstock',    bg: 'bg-violet-50', text: 'text-violet-600', border: 'border-violet-100' },
};

function KPICard({ label, value, sub, icon: Icon, colorClass = 'text-blue-700', bgClass = 'bg-blue-50', testId }) {
  return (
    <div data-testid={testId} className="bg-white border border-gray-200 rounded-md p-4">
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{label}</p>
        <div className={`w-7 h-7 rounded-md ${bgClass} flex items-center justify-center`}>
          <Icon size={14} className={colorClass} strokeWidth={1.5} />
        </div>
      </div>
      <p className={`text-2xl font-black ${colorClass}`} style={{ fontFamily: 'Chivo, sans-serif' }}>{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-1">{sub}</p>}
    </div>
  );
}

function SkeletonBlock({ h = 'h-8', w = 'w-full' }) {
  return <div className={`${h} ${w} bg-gray-100 rounded skeleton`} />;
}

const TABS = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'sku', label: 'SKU Deep Dive', icon: Package },
  { id: 'timeline', label: 'Order Timeline', icon: Calendar },
  { id: 'recommendation', label: 'AI Insights', icon: Target },
];

const SKU_SORT_COLS = ['sku_name', 'primary_mtd', 'secondary_qty', 'opening_stock', 'closing_stock', 'current_stock', 'stock_days', 'velocity'];

function StatusDot({ status }) {
  const dots = {
    out_of_stock: 'bg-red-500', critical: 'bg-red-400', low: 'bg-amber-400',
    normal: 'bg-emerald-500', high: 'bg-blue-400', overstock: 'bg-violet-400'
  };
  const sc = STATUS_CONFIG[status] || STATUS_CONFIG.normal;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold ${sc.bg} ${sc.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dots[status] || 'bg-gray-400'}`} />
      {sc.label}
    </span>
  );
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-gray-200 shadow-md rounded-md p-3 text-xs">
      <p className="font-semibold text-gray-700 mb-1">{label}</p>
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
          <span className="text-gray-500">{p.name}:</span>
          <span className="font-mono font-semibold text-gray-800">{fmt(p.value, 1)}</span>
        </div>
      ))}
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
        {[1,2,3,4].map(i => <div key={i} className="bg-white border border-gray-200 rounded-md p-4 h-24 skeleton" />)}
      </div>
      <div className="h-64 bg-white border border-gray-200 rounded-md skeleton" />
    </div>
  );

  const kpis = detail?.kpis || {};
  const flow = detail?.stock_flow || {};
  const trend = detail?.daily_trend || [];
  const cats = detail?.category_breakdown || [];

  const stockFlowData = [
    { name: 'Opening\nStock', value: flow.opening || 0, fill: '#1D4ED8' },
    { name: 'Primary\nIn', value: flow.primary_in || 0, fill: '#059669' },
    { name: 'Secondary\nOut', value: -(flow.secondary_out || 0), fill: '#DC2626' },
    { name: 'Closing\nStock', value: flow.closing || 0, fill: '#4B5563' },
  ];

  return (
    <div className="space-y-4">
      {/* KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <KPICard label="Primary Qty (MTD)" value={fmt(kpis.primary_qty)} sub={`₹${fmt(kpis.primary_value)}`} icon={TrendingUp} colorClass="text-blue-700" bgClass="bg-blue-50" testId="dist-kpi-primary" />
        <KPICard label="Secondary Qty" value={fmt(kpis.secondary_qty)} sub={`₹${fmt(kpis.secondary_value)}`} icon={BarChart2} colorClass="text-emerald-700" bgClass="bg-emerald-50" testId="dist-kpi-secondary" />
        <KPICard label="Opening Stock" value={fmt(kpis.opening_stock)} sub={`₹${fmt(kpis.opening_value)}`} icon={Package} colorClass="text-slate-600" bgClass="bg-slate-50" testId="dist-kpi-opening" />
        <KPICard label="Closing Stock" value={fmt(kpis.closing_stock)} sub={`₹${fmt(kpis.closing_value)}`} icon={Package} colorClass="text-gray-700" bgClass="bg-gray-50" testId="dist-kpi-closing" />
        <KPICard label="Current Stock" value={fmt(kpis.current_stock)} sub={`${kpis.total_skus || '—'} SKUs`} icon={Activity} colorClass="text-indigo-700" bgClass="bg-indigo-50" testId="dist-kpi-current" />
        <KPICard label="DOH / Velocity" value={`${kpis.stock_days > 0 ? kpis.stock_days.toFixed(1) : '—'}d`} sub={`${kpis.velocity > 0 ? kpis.velocity.toFixed(2) : '—'} units/day`} icon={Zap} colorClass="text-amber-700" bgClass="bg-amber-50" testId="dist-kpi-doh" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Daily Trend */}
        <div className="lg:col-span-2 bg-white border border-gray-200 rounded-md p-5" data-testid="daily-trend-chart">
          <h3 className="text-sm font-bold text-gray-800 mb-4" style={{ fontFamily: 'Chivo, sans-serif' }}>
            Daily Sales Trend — Primary vs Secondary
          </h3>
          {trend.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <ComposedChart data={trend} margin={{ top: 0, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 10, fontFamily: 'IBM Plex Mono' }} tickFormatter={v => v?.slice(5)} />
                <YAxis tick={{ fontSize: 10, fontFamily: 'IBM Plex Mono' }} />
                <Tooltip content={<CustomTooltip />} />
                <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="primary" name="Primary" fill="#1D4ED8" opacity={0.85} radius={[2,2,0,0]} />
                <Line dataKey="secondary" name="Secondary" stroke="#059669" strokeWidth={2} dot={{ r: 3, fill: '#059669' }} type="monotone" />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-40 flex items-center justify-center text-gray-300 text-sm">
              <div className="text-center">
                <Calendar size={28} className="mx-auto mb-2" strokeWidth={1} />
                No date-wise data available (Date column may be empty)
              </div>
            </div>
          )}
        </div>

        {/* Stock Flow */}
        <div className="bg-white border border-gray-200 rounded-md p-5" data-testid="stock-flow-chart">
          <h3 className="text-sm font-bold text-gray-800 mb-4" style={{ fontFamily: 'Chivo, sans-serif' }}>Stock Movement</h3>
          <div className="space-y-3">
            {[
              { label: 'Opening Stock', value: flow.opening, color: 'bg-blue-600', textColor: 'text-blue-700' },
              { label: '+ Primary In', value: flow.primary_in, color: 'bg-emerald-500', textColor: 'text-emerald-700', prefix: '+' },
              { label: '— Secondary Out', value: flow.secondary_out, color: 'bg-red-400', textColor: 'text-red-600', prefix: '-' },
              { label: 'Closing Stock', value: flow.closing, color: 'bg-gray-600', textColor: 'text-gray-700' },
              { label: 'Current Stock', value: flow.current, color: 'bg-indigo-600', textColor: 'text-indigo-700', bold: true },
            ].map((item, i) => (
              <div key={i}>
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-xs font-semibold ${item.textColor}`}>{item.label}</span>
                  <span className={`text-sm font-mono font-bold ${item.textColor}`}>{item.prefix || ''}{fmt(item.value)}</span>
                </div>
                {item.value > 0 && (
                  <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${item.color} rounded-full transition-all duration-500`}
                      style={{ width: `${Math.min(100, ((item.value) / (Math.max(flow.opening, flow.closing, flow.primary_in, 1))) * 100)}%` }}
                    />
                  </div>
                )}
                {i === 1 && <div className="border-t border-dashed border-gray-200 my-2" />}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Category Breakdown */}
      {cats.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-md p-5" data-testid="category-chart">
          <h3 className="text-sm font-bold text-gray-800 mb-4" style={{ fontFamily: 'Chivo, sans-serif' }}>Category Breakdown</h3>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={cats} layout="vertical" margin={{ top: 0, right: 20, bottom: 0, left: 80 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10, fontFamily: 'IBM Plex Mono' }} />
                <YAxis dataKey="name" type="category" tick={{ fontSize: 10, fontFamily: 'IBM Plex Mono' }} width={78} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="value" name="Qty" fill="#1D4ED8" opacity={0.85} radius={[0,2,2,0]} />
              </BarChart>
            </ResponsiveContainer>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={cats} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={2}>
                  {cats.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v) => fmt(v)} />
                <Legend iconSize={8} wrapperStyle={{ fontSize: 10 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================
// SKU TAB
// ============================
function SKUTab({ skuData, loading }) {
  const [sortCol, setSortCol] = useState('primary_mtd');
  const [sortDir, setSortDir] = useState('desc');
  const [search, setSearch] = useState('');

  if (loading) return <div className="h-64 bg-white border border-gray-200 rounded-md skeleton" />;

  const skus = (skuData?.skus || [])
    .filter(s => !search || s.sku_name?.toLowerCase().includes(search.toLowerCase()) || s.category?.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      const av = a[sortCol] ?? 0;
      const bv = b[sortCol] ?? 0;
      if (typeof av === 'number') return sortDir === 'asc' ? av - bv : bv - av;
      return sortDir === 'asc' ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
    });

  const handleSort = (col) => {
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortCol(col); setSortDir('desc'); }
  };

  const SortIcon = ({ col }) => sortCol === col ? (
    <span className="text-blue-600 ml-1">{sortDir === 'asc' ? '↑' : '↓'}</span>
  ) : <span className="text-gray-300 ml-1">↕</span>;

  const cols = [
    { key: 'sku_name', label: 'SKU / Product' },
    { key: 'category', label: 'Category' },
    { key: 'primary_mtd', label: 'Primary MTD' },
    { key: 'secondary_qty', label: 'Secondary' },
    { key: 'opening_stock', label: 'Opening Stock' },
    { key: 'closing_stock', label: 'Closing Stock' },
    { key: 'current_stock', label: 'Current Stock' },
    { key: 'stock_days', label: 'DOH (d)' },
    { key: 'velocity', label: 'Velocity/d' },
    { key: 'stock_status', label: 'Status' },
  ];

  return (
    <div className="bg-white border border-gray-200 rounded-md overflow-hidden" data-testid="sku-table">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <p className="text-sm font-bold text-gray-800" style={{ fontFamily: 'Chivo, sans-serif' }}>
          SKU Deep Dive — {skuData?.total_skus || 0} SKUs
        </p>
        <div className="flex items-center gap-2">
          <input
            data-testid="sku-search"
            type="text"
            placeholder="Search SKU..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="text-xs border border-gray-200 rounded-md px-3 py-1.5 outline-none focus:border-blue-400"
          />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs data-table">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              {cols.map(c => (
                <th
                  key={c.key}
                  onClick={() => handleSort(c.key)}
                  className="px-3 py-2.5 text-left font-bold text-gray-500 uppercase tracking-wider cursor-pointer hover:text-gray-800 whitespace-nowrap select-none"
                >
                  {c.label}<SortIcon col={c.key} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {skus.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-gray-400">
                  <Package size={24} className="mx-auto mb-2 text-gray-300" strokeWidth={1} />
                  No SKU data available
                </td>
              </tr>
            ) : skus.map((sku, i) => (
              <tr key={i} data-testid={`sku-row-${i}`} className="hover:bg-slate-50 transition-colors">
                <td className="px-3 py-2">
                  <div>
                    <p className="font-semibold text-gray-800">{sku.sku_name || '—'}</p>
                    {sku.sku_id !== sku.sku_name && <p className="text-gray-400 font-mono text-xs">{sku.sku_id}</p>}
                  </div>
                </td>
                <td className="px-3 py-2 text-gray-500">{sku.category || '—'}<br /><span className="text-gray-300">{sku.sub_category}</span></td>
                <td className="px-3 py-2 font-mono font-semibold text-blue-700 text-right">{fmt(sku.primary_mtd)}</td>
                <td className="px-3 py-2 font-mono text-emerald-700 text-right">{fmt(sku.secondary_qty)}</td>
                <td className="px-3 py-2 font-mono text-gray-600 text-right">{fmt(sku.opening_stock)}</td>
                <td className="px-3 py-2 font-mono text-gray-600 text-right">{fmt(sku.closing_stock)}</td>
                <td className="px-3 py-2 font-mono font-semibold text-gray-800 text-right">{fmt(sku.current_stock)}</td>
                <td className="px-3 py-2 font-mono text-right">
                  <span className={sku.stock_days < 10 ? 'text-red-600 font-bold' : sku.stock_days > 45 ? 'text-violet-600 font-bold' : 'text-gray-700'}>
                    {sku.stock_days > 0 ? sku.stock_days.toFixed(1) : '—'}d
                  </span>
                </td>
                <td className="px-3 py-2 font-mono text-gray-600 text-right">{sku.velocity > 0 ? sku.velocity.toFixed(2) : '—'}</td>
                <td className="px-3 py-2"><StatusDot status={sku.stock_status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================
// TIMELINE TAB
// ============================
function TimelineTab({ timeline, loading }) {
  const [expandedOrder, setExpandedOrder] = useState(null);

  if (loading) return <div className="h-64 bg-white border border-gray-200 rounded-md skeleton" />;

  const orders = timeline?.orders || [];

  if (orders.length === 0) {
    return (
      <div className="bg-white border border-gray-200 rounded-md p-12 text-center text-gray-400" data-testid="timeline-empty">
        <Calendar size={32} className="mx-auto mb-3 text-gray-300" strokeWidth={1} />
        <p className="font-semibold">No order timeline data</p>
        <p className="text-sm mt-1">{timeline?.message || 'Upload Primary Sales file with Order Id and Date columns'}</p>
      </div>
    );
  }

  const maxValue = Math.max(...orders.map(o => o.total_value || 0), 1);

  return (
    <div className="space-y-3" data-testid="order-timeline">
      {/* Summary bar */}
      <div className="bg-white border border-gray-200 rounded-md px-5 py-3 flex flex-wrap gap-6 text-sm">
        <div>
          <span className="text-gray-400 text-xs uppercase tracking-wider">Total Orders</span>
          <p className="font-black text-gray-900 text-xl" style={{ fontFamily: 'Chivo, sans-serif' }}>{timeline.total_orders}</p>
        </div>
        <div>
          <span className="text-gray-400 text-xs uppercase tracking-wider">Total Qty</span>
          <p className="font-black text-blue-700 text-xl" style={{ fontFamily: 'Chivo, sans-serif' }}>{fmt(timeline.total_qty)}</p>
        </div>
        <div>
          <span className="text-gray-400 text-xs uppercase tracking-wider">Total Value</span>
          <p className="font-black text-emerald-700 text-xl" style={{ fontFamily: 'Chivo, sans-serif' }}>₹{fmt(timeline.total_value)}</p>
        </div>
      </div>

      {/* Timeline */}
      <div className="relative">
        {orders.map((order, i) => {
          const isExpanded = expandedOrder === order.order_id;
          const intensity = Math.min(1, (order.total_value || 0) / maxValue);
          const isLarge = intensity > 0.6;
          const isMedium = intensity > 0.3;

          return (
            <div key={i} className="relative pl-10 pb-4" data-testid={`order-node-${i}`}>
              {/* Timeline line */}
              {i < orders.length - 1 && (
                <div className="absolute left-4 top-5 bottom-0 w-px bg-gray-200" />
              )}
              {/* Node dot */}
              <div className={`absolute left-2.5 top-3 w-3 h-3 rounded-full border-2 border-white shadow
                ${isLarge ? 'bg-blue-700' : isMedium ? 'bg-blue-400' : 'bg-gray-300'}`}
              />
              {/* Card */}
              <div
                className="timeline-node bg-white border border-gray-200 rounded-md overflow-hidden cursor-pointer hover:border-blue-200"
                onClick={() => setExpandedOrder(isExpanded ? null : order.order_id)}
              >
                <div className="flex items-center justify-between px-4 py-3">
                  <div className="flex items-center gap-4">
                    {order.date && (
                      <div className="text-center min-w-12">
                        <p className="text-xs font-mono text-gray-400">{order.date?.slice(0, 7)}</p>
                        <p className="text-lg font-black text-gray-800" style={{ fontFamily: 'Chivo, sans-serif' }}>{order.date?.slice(8, 10)}</p>
                      </div>
                    )}
                    <div>
                      <p className="text-xs font-mono text-gray-400 mb-0.5">Order #{order.order_id?.replace('DAY-', '')}</p>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-semibold text-blue-700">{fmt(order.total_qty)} units</span>
                        {order.total_value > 0 && (
                          <span className="text-sm font-semibold text-emerald-700">₹{fmt(order.total_value)}</span>
                        )}
                        <span className="text-xs text-gray-400">{order.product_count} SKUs</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-24 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-600 rounded-full" style={{ width: `${intensity * 100}%` }} />
                    </div>
                    {isExpanded ? <ChevronUp size={14} className="text-gray-400" /> : <ChevronDown size={14} className="text-gray-400" />}
                  </div>
                </div>

                {/* Expanded products */}
                {isExpanded && order.products?.length > 0 && (
                  <div className="border-t border-gray-100 bg-gray-50 px-4 py-3">
                    <div className="grid grid-cols-1 gap-1">
                      {order.products.map((p, pi) => (
                        <div key={pi} className="flex items-center justify-between py-1 border-b border-gray-100 last:border-0">
                          <div className="flex items-center gap-2">
                            <ShoppingCart size={10} className="text-gray-400" />
                            <span className="text-xs text-gray-700 font-medium">{p.sku}</span>
                            {p.category && <span className="text-xs text-gray-400">({p.category})</span>}
                          </div>
                          <div className="flex items-center gap-4 text-xs font-mono">
                            {p.qty > 0 && <span className="text-blue-600 font-semibold">{fmt(p.qty)} units</span>}
                            {p.value > 0 && <span className="text-emerald-600">₹{fmt(p.value)}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================
// RECOMMENDATION TAB
// ============================
function RecommendationTab({ rec, loading }) {
  if (loading) return <div className="h-64 bg-white border border-gray-200 rounded-md skeleton" />;
  if (!rec) return null;

  const healthColors = {
    healthy:  { ring: '#059669', bg: 'bg-emerald-50',  text: 'text-emerald-700',  border: 'border-emerald-200' },
    caution:  { ring: '#D97706', bg: 'bg-amber-50',    text: 'text-amber-700',    border: 'border-amber-200' },
    warning:  { ring: '#DC2626', bg: 'bg-red-50',      text: 'text-red-600',      border: 'border-red-200' },
    critical: { ring: '#DC2626', bg: 'bg-red-100',     text: 'text-red-700',      border: 'border-red-300' },
  };
  const hc = healthColors[rec.overall_health] || healthColors.caution;

  const priorityConfig = {
    critical: { bg: 'bg-red-50',     text: 'text-red-700',     border: 'border-red-200',    label: 'CRITICAL', dot: 'bg-red-500' },
    high:     { bg: 'bg-amber-50',   text: 'text-amber-700',   border: 'border-amber-200',  label: 'HIGH',     dot: 'bg-amber-500' },
    medium:   { bg: 'bg-blue-50',    text: 'text-blue-700',    border: 'border-blue-200',   label: 'MEDIUM',   dot: 'bg-blue-500' },
    low:      { bg: 'bg-slate-50',   text: 'text-slate-600',   border: 'border-slate-200',  label: 'LOW',      dot: 'bg-slate-400' },
    positive: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', label: 'GOOD',    dot: 'bg-emerald-500' },
  };

  const r = 40;
  const circ = 2 * Math.PI * r;
  const dash = circ * (rec.score / 100);

  return (
    <div className="space-y-4" data-testid="recommendation-section">
      {/* Health Score Card */}
      <div className={`bg-white border ${hc.border} rounded-md p-6`}>
        <div className="flex items-center gap-8">
          <div className="flex-shrink-0">
            <svg width="100" height="100" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r={r} fill="none" stroke="#f1f5f9" strokeWidth="8" />
              <circle
                cx="50" cy="50" r={r}
                fill="none"
                stroke={hc.ring}
                strokeWidth="8"
                strokeDasharray={`${dash} ${circ}`}
                strokeDashoffset={circ / 4}
                strokeLinecap="round"
                className="score-ring"
              />
              <text x="50" y="46" textAnchor="middle" className="font-black" style={{ fontSize: 20, fontFamily: 'Chivo', fill: hc.ring, fontWeight: 900 }}>{rec.score}</text>
              <text x="50" y="60" textAnchor="middle" style={{ fontSize: 8, fontFamily: 'IBM Plex Mono', fill: '#94a3b8' }}>/ 100</text>
            </svg>
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Distributor Health Score</p>
            <h3 className={`text-2xl font-black ${hc.text} mb-2`} style={{ fontFamily: 'Chivo, sans-serif' }}>{rec.health_label}</h3>
            <div className="grid grid-cols-2 gap-x-8 gap-y-1 text-xs text-gray-500">
              <span>Stock Days: <strong className="text-gray-800">{rec.metrics?.stock_days?.toFixed(1)}d</strong></span>
              <span>Velocity: <strong className="text-gray-800">{rec.metrics?.velocity?.toFixed(2)}/d</strong></span>
              <span>Primary Qty: <strong className="text-gray-800">{fmt(rec.metrics?.primary_qty)}</strong></span>
              <span>Secondary Qty: <strong className="text-gray-800">{fmt(rec.metrics?.secondary_qty)}</strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* Recommendations */}
      <div className="bg-white border border-gray-200 rounded-md p-5">
        <h3 className="text-sm font-bold text-gray-800 mb-4" style={{ fontFamily: 'Chivo, sans-serif' }}>Action Recommendations</h3>
        <div className="space-y-3">
          {(rec.recommendations || []).map((r, i) => {
            const pc = priorityConfig[r.priority] || priorityConfig.low;
            return (
              <div key={i} data-testid={`recommendation-${i}`} className={`border ${pc.border} ${pc.bg} rounded-md p-4`}>
                <div className="flex items-start gap-3">
                  <div className={`mt-0.5 w-2 h-2 rounded-full flex-shrink-0 ${pc.dot}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-xs font-bold uppercase tracking-wider ${pc.text}`}>{pc.label}</span>
                      <span className="text-xs text-gray-400 capitalize">{r.type}</span>
                    </div>
                    <p className={`text-sm font-medium ${pc.text} mb-1`}>{r.message}</p>
                    {r.action && (
                      <p className="text-xs text-gray-500">→ {r.action}</p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Insights */}
      {rec.insights?.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-md p-5">
          <h3 className="text-sm font-bold text-gray-800 mb-3" style={{ fontFamily: 'Chivo, sans-serif' }}>Data Insights</h3>
          <div className="space-y-2">
            {rec.insights.map((insight, i) => (
              <div key={i} className="flex items-start gap-2.5">
                <Info size={13} className="text-blue-400 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-gray-600">{insight}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================
// MAIN DISTRIBUTOR DETAIL
// ============================
export default function DistributorDetail() {
  const { sessionId, distName } = useParams();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('overview');
  const [detail, setDetail] = useState(null);
  const [skuData, setSkuData] = useState(null);
  const [timeline, setTimeline] = useState(null);
  const [recommendation, setRecommendation] = useState(null);
  const [loading, setLoading] = useState(true);

  const decodedName = decodeURIComponent(distName || '');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const encodedName = encodeURIComponent(decodedName);
      const [d, s, t, r] = await Promise.all([
        axios.get(`${API}/session/${sessionId}/distributor/${encodedName}`),
        axios.get(`${API}/session/${sessionId}/distributor/${encodedName}/skus`),
        axios.get(`${API}/session/${sessionId}/distributor/${encodedName}/timeline`),
        axios.get(`${API}/session/${sessionId}/distributor/${encodedName}/recommendation`),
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

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const info = detail?.info || {};
  const kpis = detail?.kpis || {};

  return (
    <div className="min-h-screen bg-slate-50">
      <NavBar sessionId={sessionId} />

      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 py-6">
        {/* Back + Header */}
        <div className="flex items-start gap-4 mb-5">
          <button
            data-testid="back-to-overview"
            onClick={() => navigate(`/dashboard/${sessionId}`)}
            className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 transition-colors mt-1"
          >
            <ArrowLeft size={15} /> Overview
          </button>
          <div className="flex-1">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-black text-gray-900" style={{ fontFamily: 'Chivo, sans-serif' }}>
                {loading ? '...' : decodedName}
              </h1>
              {!loading && kpis.stock_status && <StatusDot status={kpis.stock_status} />}
            </div>
            <div className="flex flex-wrap gap-3 mt-1 text-xs text-gray-400">
              {info.zone && <span>Zone: <strong className="text-gray-600">{info.zone}</strong></span>}
              {info.region && <span>Region: <strong className="text-gray-600">{info.region}</strong></span>}
              {info.super_stockist && <span>Super Stockist: <strong className="text-gray-600">{info.super_stockist}</strong></span>}
              {info.ase && <span>ASE: <strong className="text-gray-600">{info.ase}</strong></span>}
              {info.so && <span>SO: <strong className="text-gray-600">{info.so}</strong></span>}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-md mb-6 w-fit" data-testid="detail-tabs">
          {TABS.map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                data-testid={`tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`tab-btn flex items-center gap-1.5 px-3 py-1.5 rounded text-sm font-medium
                  ${activeTab === tab.id ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}
              >
                <Icon size={13} strokeWidth={1.5} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div data-testid="tab-content">
          {activeTab === 'overview' && <OverviewTab detail={detail} loading={loading} />}
          {activeTab === 'sku' && <SKUTab skuData={skuData} loading={loading} />}
          {activeTab === 'timeline' && <TimelineTab timeline={timeline} loading={loading} />}
          {activeTab === 'recommendation' && <RecommendationTab rec={recommendation} loading={loading} />}
        </div>
      </div>
    </div>
  );
}
