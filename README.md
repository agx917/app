# FMCG Intelligence Dashboard

A **fully dynamic, real-time FMCG distribution analytics dashboard** with glassmorphism UI, dark/light mode, and zero external database dependency. Upload your Excel files and instantly get distributor-level deep-dive analytics.

---

## Features

### Upload
- **3 Excel/CSV file types**: Primary Sales, Secondary Sales, Opening/Closing Stock Report
- **Fuzzy column header detection** — works with any column naming convention
- Drag-and-drop or click-to-browse upload zones
- Auto-detects date range from uploaded data

### Overview Dashboard
- **KPI Summary**: Total Distributors, Primary MTD Qty & Value, Secondary Qty & Value, Avg Days on Hand, Critical & Overstock counts
- **Sortable & Filterable Distributor Table**: Sort by any metric, filter by stock status
- Real-time search across distributor name, zone, region

### Distributor Deep Dive (4 Tabs)

#### 1. Overview Tab
- KPI Cards: Opening Stock, Primary MTD, Secondary MTD, Current Stock, Velocity/day, DOH
- **Daily Trend Chart** — ComposedChart with Primary Qty (bars) vs Secondary Qty (line)
- **Horizontal Stock Flow Funnel Chart** — Visual waterfall: Opening + Primary − Secondary = Current
- Category Breakdown horizontal bar chart

#### 2. SKU Deep Dive Tab
- Full SKU-level table (Primary MTD, Secondary Sold, Opening/Current Stock, Price/Unit, Velocity, DOH, Status)
- **Expandable rows**: Click any SKU to reveal:
  - Daily Primary In vs Secondary Out chart + Running Balance line
  - Day-by-day tabular breakdown with +/− notation and running balance

#### 3. Order Timeline Tab
- **Vertical bi-directional flowchart** — Primary Inflow (left) vs Secondary Outflow (right) per day
- Click any date node to expand per-SKU breakdown
- Summary: Total days, Primary Qty, Secondary Qty, Primary Value

#### 4. AI Insights Tab (Rule-Based)
- **Distributor Health Score** (0–100) with animated SVG score ring
- Scored on: stock health, primary-secondary sell-through ratio, velocity, SKU activation, value analysis
- Priority-coded action recommendations (Critical / High / Medium / Positive)
- Data insights with run-rate projections and depletion analysis

---

## Core Formula
```
Current Stock = Opening Stock (Prev Month Closing) + Primary (MTD) − Secondary (MTD)
```

---

## Tech Stack

| Layer     | Technology                                |
|-----------|-------------------------------------------|
| Frontend  | React 19, Tailwind CSS, Recharts          |
| Backend   | FastAPI (Python), Pandas, NumPy           |
| Storage   | **None** — all in-memory per session UUID |
| Files     | Excel (.xlsx, .xls), CSV                  |

---

## Project Structure

```
/
├── backend/
│   ├── server.py              # FastAPI — file parsing, KPI computation, all API routes
│   ├── requirements.txt
│   └── .env
├── frontend/
│   ├── src/
│   │   ├── App.js             # Theme provider + background image switching (glass effect)
│   │   ├── index.css          # Glassmorphism utilities, fonts, animations
│   │   ├── pages/
│   │   │   ├── UploadPage.jsx
│   │   │   ├── Overview.jsx
│   │   │   └── DistributorDetail.jsx
│   │   └── components/
│   │       └── NavBar.jsx
│   ├── tailwind.config.js
│   └── package.json
└── README.md
```

---

## API Endpoints

| Method | Path                                                  | Description                              |
|--------|-------------------------------------------------------|------------------------------------------|
| POST   | `/api/upload`                                         | Upload up to 3 Excel/CSV files           |
| GET    | `/api/session/{id}/distributors`                      | All distributors with KPIs + summary     |
| GET    | `/api/session/{id}/distributor/{name}`                | Single distributor detail + daily trend  |
| GET    | `/api/session/{id}/distributor/{name}/skus`           | SKU-level breakdown                      |
| GET    | `/api/session/{id}/distributor/{name}/sku-daily`      | Per-SKU daily running balance            |
| GET    | `/api/session/{id}/distributor/{name}/timeline`       | Order timeline for flowchart             |
| GET    | `/api/session/{id}/distributor/{name}/recommendation` | Rule-based health score + recs           |
| GET    | `/api/session/{id}/columns`                           | Detected column mappings                 |
| GET    | `/api/health`                                         | Health check                             |

---

## Local Setup

### Backend
```bash
cd backend
pip install -r requirements.txt
uvicorn server:app --reload --port 8001
```

### Frontend
```bash
cd frontend
yarn install
REACT_APP_BACKEND_URL=http://localhost:8001 yarn start
```

---

## Excel File Formats

### Primary Sales
Key columns: `Date`, `Distributor`, `Product`, `Qty( StdUnit )`, `Net Order Value`, `Zone`, `Region`

### Secondary Sales
Key columns: `Order Date`, `Distributor`, `Product`, `Qty ( StdUnit )`, `Sale Value`, `Beat`, `Outlet Name`

### Stock Report (Opening/Closing)
Key columns: `Distributor Name`, `Product`, `Opening Stock Qty ( StdUnit )`, `Closing Stock Qty ( StdUnit )`, `Closing Stock Value`, `Per Day Stock utilization (Std Unit)`, `Stock Days`

> Column detection is fuzzy — minor naming variations (spaces, capitalization) handled automatically.

---

## Design System

- **Fonts**: Times New Roman (headings), Manrope (body), JetBrains Mono (numbers/data)
- **Theme**: Glassmorphism — `backdrop-blur-xl` + semi-transparent surfaces over gradient backgrounds
- **Light mode**: Frosted glass gradient background, white/60 opacity cards
- **Dark mode**: Obsidian dark gradient, slate-900/60 opacity cards
- **Colors**: Blue (primary sales), Emerald (secondary/healthy), Amber (warning), Rose (critical), Violet (overstock/balance)

---

## Extending / Editing

All business logic is concentrated in two places:
- `backend/server.py` — all data processing, formulas, and API endpoints
- `frontend/src/pages/` — all UI components

To add a new KPI: compute in `server.py`, return in response, render in the relevant JSX component.

---

*FastAPI + React + Pandas + Recharts + Tailwind CSS + Glassmorphism*
