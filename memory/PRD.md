# FMCG Intelligence Dashboard — PRD

## Problem Statement
Dynamic FMCG distribution analytics dashboard. Upload 3 Excel files (Primary Sales, Secondary Sales, Stock Report). Auto-detects column headers, computes `Current Stock = Opening + Primary − Secondary`. Full glassmorphism UI with dark/light mode toggle.

## Architecture

### Tech Stack
- **Frontend**: React 19, Tailwind CSS, Recharts, React Router
- **Backend**: FastAPI (Python), Pandas, NumPy
- **Storage**: In-memory per session UUID (no external database)
- **Design**: Glassmorphism (backdrop-blur-xl), Manrope + Times New Roman + JetBrains Mono

### File Structure
```
/app/
├── backend/server.py              # All APIs, Pandas processing, KPI computation
├── frontend/src/
│   ├── App.js                     # Theme provider + background image switching
│   ├── index.css                  # Glassmorphism CSS (.glass-card, .glass-nav), animations
│   ├── pages/
│   │   ├── UploadPage.jsx         # Split layout upload page with dark mode
│   │   ├── Overview.jsx           # KPI summary + distributor table
│   │   └── DistributorDetail.jsx  # 4-tab distributor deep dive
│   └── components/NavBar.jsx      # Glass navbar with theme toggle
├── tailwind.config.js             # Font families (Manrope, Times New Roman, JetBrains Mono)
└── README.md                      # Full GitHub/Claude Code documentation
```

## Core Formula
```
Current Stock = Opening Stock (Prev Month Closing) + Primary (MTD) − Secondary (MTD)
```

## Key API Endpoints
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/upload` | Upload 3 Excel/CSV files |
| GET | `/api/session/{id}/distributors` | All distributors + summary KPIs |
| GET | `/api/session/{id}/distributor/{name}` | Single distributor detail |
| GET | `/api/session/{id}/distributor/{name}/skus` | SKU breakdown |
| GET | `/api/session/{id}/distributor/{name}/sku-daily` | Per-SKU daily balance |
| GET | `/api/session/{id}/distributor/{name}/timeline` | Order timeline |
| GET | `/api/session/{id}/distributor/{name}/recommendation` | Health score + recs |
| GET | `/api/session/{id}/columns` | Detected column mappings |

**CRITICAL**: Route ordering in server.py — `{dist_name:path}` MUST be registered LAST (after /skus, /sku-daily, /timeline, /recommendation). This is a recurring bug risk.

## What's Implemented

### SKU Deep Dive Math (Fully Verified - 34/34 tests pass)
- [x] Opening stock per SKU from stock_report `Closing Stock Qty (StdUnit)` column
- [x] Primary qty + value per SKU from primary_sales
- [x] Secondary qty + value per SKU from secondary_sales
- [x] Current Stock = Opening + Primary − Secondary (per SKU)
- [x] SKU C edge case: no primary this month → current = opening − secondary ✅
- [x] Daily running balance starts from opening_stock (not 0)
- [x] Daily field: `current_stock` (renamed from running_balance)
- [x] Opening stock display above daily chart
- [x] Daily table: Date, Primary In, Primary ₹, Secondary Out, Secondary ₹, Current Stock Qty
- [x] Daily chart: Primary In (blue bar) + Secondary Out (red bar) + Current Stock (purple line)

### UploadPage (Complete)
- [x] 3 drag-and-drop / click-to-browse upload zones (Primary, Secondary, Stock)
- [x] Dark mode toggle with background image switching
- [x] Glassmorphism glass-card upload zones
- [x] Split layout (upload zones left, hero image right)
- [x] File validation (xlsx, xls, csv only)
- [x] Staggered entrance animations

### Overview Dashboard (Complete)
- [x] 6 KPI cards: Distributors, Primary MTD Qty+Value, Secondary Qty+Value, Avg DOH, Critical count, Overstock count
- [x] Sortable distributor table (8 column sort options)
- [x] Search by distributor/zone/region
- [x] Status filter: All / Critical / Low / Healthy / Overstock
- [x] Skeleton loading states
- [x] Direct deep-dive navigation

### DistributorDetail — 4 Tabs (Complete)
- [x] **Overview Tab**: 6 KPI cards, Daily Trend ComposedChart (Bar+Line), Horizontal Stock Flow Funnel, Category Breakdown
- [x] **SKU Deep Dive**: Sortable SKU table, expandable rows with daily Primary In vs Secondary Out chart + running balance table
- [x] **Order Timeline**: Vertical bi-directional flowchart (Primary left, Secondary right), expandable day nodes
- [x] **AI Insights**: SVG score ring (0-100), priority-coded recommendations (Critical/High/Medium/Low/Positive), data insights

### Design System (Complete)
- [x] Glassmorphism: `backdrop-blur-xl`, semi-transparent surfaces over gradient backgrounds
- [x] Light mode: Frosted glass gradient background (design agent provided image)
- [x] Dark mode: Obsidian dark gradient background (design agent provided image)
- [x] Fonts: Times New Roman (headings), Manrope (body), JetBrains Mono (numbers/data)
- [x] Animations: `animate-fade-up` stagger-1 to stagger-6
- [x] Glass pill tabs (rounded-full)
- [x] Glassmorphism navbar with backdrop blur

### Backend (Complete)
- [x] Fuzzy column header detection (handles naming variations)
- [x] Session-based in-memory data storage (UUID per upload)
- [x] Rule-based AI recommendations (stock health scoring 0-100)
- [x] Dynamic date range detection

## Dates
- 2025: Initial build — upload, parsing, core calculations
- 2025: Glassmorphism overhaul, dark mode, 4-tab deep dive, README

## Prioritized Backlog

### P0 (Blocking if broken)
- None currently known

### P1 (Next Priority)
- Multi-day trend at overview level (area chart across all distributors)
- Export to Excel/PDF button for the distributor table
- Date range filter on Overview page

### P2 (Future Enhancement)
- Upgrade AI Insights to LLM-powered (Emergent LLM Key / Claude) for natural language insights
- Beat/outlet-level secondary analysis (from secondary file)
- Comparison view: select 2-3 distributors side-by-side
- Primary vs Target % achievement (requires target file)
- Automated email report generation

## Known Issues / Risks
1. **Route ordering regression**: FastAPI `{dist_name:path}` wildcard MUST be last route registered. Fixed in iteration_2. Must not regress.
2. **Session expiry**: In-memory sessions don't persist across server restarts. User must re-upload after server restart.

## Testing
- Test report: `/app/test_reports/iteration_2.json`
- Backend: 10/10 tests passing
- Frontend: 95% — all major flows verified

## Credentials
- None required (no auth, no database)
