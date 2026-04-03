from fastapi import FastAPI, APIRouter, UploadFile, File, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import io
from datetime import datetime, timezone
from typing import Dict, List, Optional, Any
import pandas as pd
import numpy as np
from pathlib import Path
from urllib.parse import unquote

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI()
api_router = APIRouter(prefix="/api")

# In-memory session storage
sessions: Dict[str, Dict] = {}
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ============================
# FUZZY COLUMN MATCHING
# ============================
def normalize(s: str) -> str:
    return s.lower().strip().replace(' ', '').replace('(', '').replace(')', '').replace('_', '').replace('-', '').replace('/', '')

def fuzzy_find(df_cols: List[str], *patterns: str) -> Optional[str]:
    norm_map = {normalize(c): c for c in df_cols}
    for pattern in patterns:
        np_ = normalize(pattern)
        if np_ in norm_map:
            return norm_map[np_]
        for nc, orig in norm_map.items():
            if np_ == nc:
                return orig
        for nc, orig in norm_map.items():
            if np_ in nc and len(np_) > 4:
                return orig
    return None

def get_primary_col_map(df: pd.DataFrame) -> Dict:
    cols = list(df.columns)
    return {
        'date': fuzzy_find(cols, 'Date Time', 'DateTime', 'date time', 'OrderDate', 'Date'),
        'order_id': fuzzy_find(cols, 'Order Id', 'OrderId', 'Order_Id', 'order id'),
        'dist_id': fuzzy_find(cols, 'Distributor ErpId', 'DistributorErpId'),
        'dist_name': fuzzy_find(cols, 'Distributor', 'distributor', 'DistributorName'),
        'super_id': fuzzy_find(cols, 'Super Stockist ErpId', 'SuperStockistErpId'),
        'super_name': fuzzy_find(cols, 'SuperStockist Name', 'SuperStockistName', 'Super Stockist Name'),
        'sku_id': fuzzy_find(cols, 'Product ErpId', 'ProductErpId'),
        'sku_name': fuzzy_find(cols, 'Product', 'ProductName'),
        'qty_std': fuzzy_find(cols, 'Qty( StdUnit )', 'QtyStdUnit', 'Qty StdUnit', 'StdUnit'),
        'qty_unit': fuzzy_find(cols, 'Qty( Unit )', 'QtyUnit'),
        'qty_super': fuzzy_find(cols, 'Qty(SuperUnit)', 'QtySuperUnit'),
        'net_value': fuzzy_find(cols, 'Net Order Value', 'NetOrderValue', 'Net Value'),
        'ptd_value': fuzzy_find(cols, 'PTD Order Value', 'PTDOrderValue'),
        'actual_ptd': fuzzy_find(cols, 'Actual PTD', 'ActualPTD'),
        'category': fuzzy_find(cols, 'PrimaryCategory', 'Primary Category'),
        'sub_category': fuzzy_find(cols, 'SecondaryCategory', 'Secondary Category'),
        'division': fuzzy_find(cols, 'Product Division', 'ProductDivision'),
        'zone': fuzzy_find(cols, 'Zone'),
        'region': fuzzy_find(cols, 'Region'),
        'district': fuzzy_find(cols, 'District'),
        'dist_location': fuzzy_find(cols, 'Distributor Location', 'DistributorLocation'),
        'dist_type': fuzzy_find(cols, 'Distributor Type', 'DistributorType'),
    }

def get_secondary_col_map(df: pd.DataFrame) -> Dict:
    cols = list(df.columns)
    return {
        'date': fuzzy_find(cols, 'Order Date', 'Date Time', 'DateTime', 'OrderDate', 'Date'),
        'order_id': fuzzy_find(cols, 'Order No', 'Order Id', 'OrderId', 'OrderNo'),
        'dist_id': fuzzy_find(cols, 'Distributor Erp Id', 'Distributor ErpId', 'DistributorErpId'),
        'dist_name': fuzzy_find(cols, 'Distributor', 'DistributorName', 'DistributorLocalName'),
        'super_id': fuzzy_find(cols, 'SuperStockist ErpId', 'SuperStockistErpId'),
        'super_name': fuzzy_find(cols, 'SuperStockist', 'SuperStockist Name', 'SuperStockistName'),
        'sku_id': fuzzy_find(cols, 'Product ErpId', 'ProductErpId'),
        'sku_name': fuzzy_find(cols, 'Product', 'ProductName'),
        'qty_std': fuzzy_find(cols, 'Qty ( StdUnit )', 'Qty( StdUnit )', 'QtyStdUnit'),
        'qty_unit': fuzzy_find(cols, 'Qty ( Unit )', 'Qty( Unit )', 'QtyUnit'),
        'net_value': fuzzy_find(cols, 'Sale Value', 'Net Value', 'SaleValue', 'NetValue', 'Net Order Value'),
        'category': fuzzy_find(cols, 'PrimaryCategory', 'Primary Category'),
        'sub_category': fuzzy_find(cols, 'SecondaryCategory', 'Secondary Category'),
        'division': fuzzy_find(cols, 'ProductDivision', 'Product Division'),
        'beat': fuzzy_find(cols, 'Beat', 'BeatERPId'),
        'territory': fuzzy_find(cols, 'Territory', 'Territory Actual'),
        'outlet_id': fuzzy_find(cols, 'Outlet Erp Id', 'OutletErpId'),
        'outlet_name': fuzzy_find(cols, 'Outlet Name', 'OutletName'),
        'zone': fuzzy_find(cols, 'Zone'),
        'region': fuzzy_find(cols, 'Region'),
        'state': fuzzy_find(cols, 'Distributor State', 'State'),
    }

def get_stock_col_map(df: pd.DataFrame) -> Dict:
    cols = list(df.columns)
    return {
        'dist_id': fuzzy_find(cols, 'Distributor ErpId', 'DistributorErpId'),
        'dist_name': fuzzy_find(cols, 'Distributor Name', 'DistributorName'),
        'super_id': fuzzy_find(cols, 'SuperStockist ErpId', 'SuperStockistErpId'),
        'super_name': fuzzy_find(cols, 'SuperStockist Name', 'SuperStockistName'),
        'sku_id': fuzzy_find(cols, 'ProductErpId', 'Product ErpId'),
        'sku_name': fuzzy_find(cols, 'Product', 'ProductName'),
        'category': fuzzy_find(cols, 'PrimaryCategory', 'Primary Category'),
        'sub_category': fuzzy_find(cols, 'SecondaryCategory', 'Secondary Category'),
        'division': fuzzy_find(cols, 'ProductDivision', 'Product Division'),
        'indicative_price': fuzzy_find(cols, 'Indicative Price', 'IndicativePrice'),
        'opening_qty_std': fuzzy_find(cols, 'Opening Stock Qty ( StdUnit )', 'OpeningStockQtyStdUnit'),
        'opening_qty_unit': fuzzy_find(cols, 'Opening Stock Qty ( Unit )', 'OpeningStockQtyUnit'),
        'opening_value': fuzzy_find(cols, 'Opening Stock Value', 'OpeningStockValue'),
        'closing_qty_std': fuzzy_find(cols, 'Closing Stock Qty ( StdUnit )', 'ClosingStockQtyStdUnit'),
        'closing_qty_unit': fuzzy_find(cols, 'Closing Stock Qty ( Unit )', 'ClosingStockQtyUnit'),
        'closing_value': fuzzy_find(cols, 'Closing Stock Value', 'ClosingStockValue'),
        'primary_qty_std': fuzzy_find(cols, 'Primary Sales Qty ( StdUnit )', 'PrimarySalesQtyStdUnit'),
        'primary_qty_unit': fuzzy_find(cols, 'Primary Sales Qty ( Unit )', 'PrimarySalesQtyUnit'),
        'primary_value': fuzzy_find(cols, 'Primary Sales Value', 'PrimarySalesValue'),
        'secondary_qty_std': fuzzy_find(cols, 'Distributor Secondary Qty ( StdUnit )', 'DistributorSecondaryQtyStdUnit', 'Total Secondary Qty ( StdUnit )', 'TotalSecondaryQtyStdUnit'),
        'actual_secondary_qty_std': fuzzy_find(cols, 'Actual Secondary Qty ( StdUnit )', 'ActualSecondaryQtyStdUnit'),
        'dist_secondary_qty_std': fuzzy_find(cols, 'Distributor Secondary Qty ( StdUnit )', 'DistributorSecondaryQtyStdUnit'),
        'secondary_value': fuzzy_find(cols, 'Distributor Secondary Value', 'DistributorSecondaryValue', 'Total Secondary Value', 'TotalSecondaryValue'),
        'actual_secondary_value': fuzzy_find(cols, 'Actual Secondary Value', 'ActualSecondaryValue'),
        'velocity': fuzzy_find(cols, 'Per Day Stock utilization (Std Unit)', 'PerDayStockutilizationStdUnit', 'Per Day Stock Utilization'),
        'stock_days': fuzzy_find(cols, 'Stock Days', 'StockDays', 'DaysOnHand'),
        'opening_date': fuzzy_find(cols, 'Opening Stock Date', 'OpeningStockDate'),
        'closing_date': fuzzy_find(cols, 'Closing Stock Date', 'ClosingStockDate'),
        'zone': fuzzy_find(cols, 'Zone'),
        'region': fuzzy_find(cols, 'Region'),
        'asm': fuzzy_find(cols, 'ASM'),
        'ase': fuzzy_find(cols, 'ASE/TSM', 'ASETSM'),
        'so': fuzzy_find(cols, 'SO/KAE', 'SOKAE'),
        'sr': fuzzy_find(cols, 'SR'),
        'employee': fuzzy_find(cols, 'Employee', 'EmployeeName'),
        'employee_id': fuzzy_find(cols, 'Employee Erp Id', 'EmployeeErpId'),
        'gm': fuzzy_find(cols, 'GM/ZSM', 'GMZSM'),
    }

def get_reference_col_map(df: pd.DataFrame) -> Dict:
    cols = list(df.columns)
    return {
        'region': fuzzy_find(cols, 'State Sub DB/Direct DB', 'StateSubDB', 'State', 'Zone'),
        'rsm': fuzzy_find(cols, 'RSM/ASM/ASE NAME', 'RSMASM', 'RSM', 'ASM'),
        'super_name': fuzzy_find(cols, 'Name Of Distributor/Super Distributor/Super ID', 'Distributor', 'SuperDistributor'),
        'sr': fuzzy_find(cols, 'Name of TSI/SR/SO', 'TSI', 'SR', 'SO'),
        'closing_stock': fuzzy_find(cols, 'Super to DB LM', 'SuperToDBLM', 'Closing Stock'),
        'doh_days': fuzzy_find(cols, 'Stock on Hand (Days)', 'StockonHandDays', 'DOH Days'),
        'doh_months': fuzzy_find(cols, 'Stock on Hand (Month)', 'StockonHandMonth', 'DOH Months'),
        'diff': fuzzy_find(cols, 'Diff', 'Difference'),
        'condition': fuzzy_find(cols, 'Condition', 'Remarks', 'Notes'),
    }

# ============================
# UTILITIES
# ============================
def safe_float(val, default=0.0) -> float:
    try:
        if val is None:
            return default
        if isinstance(val, float) and np.isnan(val):
            return default
        return float(val)
    except Exception:
        return default

def safe_int(val, default=0) -> int:
    try:
        if val is None:
            return default
        if isinstance(val, float) and np.isnan(val):
            return default
        return int(val)
    except Exception:
        return default

def clean_val(v):
    if v is None:
        return ''
    if isinstance(v, float) and np.isnan(v):
        return 0
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, (np.floating,)):
        return round(float(v), 2)
    return v

def df_to_records(df: pd.DataFrame, max_rows: int = 300) -> List[Dict]:
    df = df.head(max_rows).copy()
    for col in df.columns:
        if 'datetime' in str(df[col].dtype).lower():
            df[col] = df[col].dt.strftime('%Y-%m-%d').fillna('')
        elif df[col].dtype == object:
            df[col] = df[col].fillna('').astype(str)
        elif df[col].dtype in ['float64', 'float32']:
            df[col] = df[col].fillna(0).round(2)
        else:
            df[col] = df[col].fillna(0)
    return df.to_dict(orient='records')

def read_file(content: bytes, filename: str) -> pd.DataFrame:
    fn = filename.lower()
    if fn.endswith('.csv'):
        df = pd.read_csv(io.BytesIO(content))
    elif fn.endswith('.xls'):
        df = pd.read_excel(io.BytesIO(content), engine='xlrd')
    else:
        df = pd.read_excel(io.BytesIO(content), engine='openpyxl')
    df.columns = [str(c).strip() for c in df.columns]
    # Drop completely empty rows
    df = df.dropna(how='all')
    return df

def get_stock_status(doh: float) -> str:
    if doh <= 0:
        return 'out_of_stock'
    elif doh < 7:
        return 'critical'
    elif doh < 15:
        return 'low'
    elif doh > 60:
        return 'overstock'
    elif doh > 45:
        return 'high'
    return 'normal'

def to_num(series: pd.Series) -> pd.Series:
    return pd.to_numeric(series, errors='coerce').fillna(0)

def safe_str(val) -> str:
    """Convert value to string, replacing NaN/None/nan with empty string."""
    if val is None:
        return ''
    try:
        if isinstance(val, float) and np.isnan(val):
            return ''
    except Exception:
        pass
    s = str(val).strip()
    return '' if s.lower() in ('nan', 'none', 'nat', '') else s

def filter_dist(df: pd.DataFrame, dist_col: str, dist_name: str) -> pd.DataFrame:
    return df[df[dist_col].astype(str).str.strip().str.lower() == dist_name.strip().lower()]

def filter_dist_fuzzy(df: pd.DataFrame, dist_col: str, dist_name: str) -> pd.DataFrame:
    return df[df[dist_col].astype(str).str.contains(dist_name.strip(), case=False, na=False, regex=False)]

# ============================
# UPLOAD ENDPOINT
# ============================
@api_router.post("/upload")
async def upload_files(
    primary_sales: Optional[UploadFile] = File(None),
    secondary_sales: Optional[UploadFile] = File(None),
    stock_report: Optional[UploadFile] = File(None),
):
    session_id = str(uuid.uuid4())
    session = {
        "id": session_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "files": {},
        "col_maps": {},
        "date_range": None
    }

    file_config = [
        ("primary_sales", primary_sales, get_primary_col_map),
        ("secondary_sales", secondary_sales, get_secondary_col_map),
        ("stock_report", stock_report, get_stock_col_map),
    ]

    detected_info = {}
    all_dates = []

    for file_type, upload_file, map_fn in file_config:
        if not upload_file or not upload_file.filename:
            continue
        try:
            content = await upload_file.read()
            df = read_file(content, upload_file.filename)
            col_map = map_fn(df)

            date_col = col_map.get('date') or col_map.get('opening_date')
            if date_col and date_col in df.columns:
                dates = pd.to_datetime(df[date_col], errors='coerce').dropna()
                if len(dates) > 0:
                    all_dates.extend([dates.min(), dates.max()])

            session["files"][file_type] = {
                "df": df,
                "rows": len(df),
                "columns": list(df.columns),
                "filename": upload_file.filename
            }
            session["col_maps"][file_type] = col_map

            detected_info[file_type] = {
                "rows": len(df),
                "columns": list(df.columns),
                "filename": upload_file.filename,
                "col_map": {k: v for k, v in col_map.items() if v}
            }
        except Exception as e:
            logger.error(f"Error reading {file_type}: {e}")
            raise HTTPException(status_code=400, detail=f"Error reading {file_type} ({upload_file.filename}): {str(e)}")

    if not session["files"]:
        raise HTTPException(status_code=400, detail="No valid files uploaded")

    if all_dates:
        min_d = min(all_dates)
        max_d = max(all_dates)
        session["date_range"] = {
            "min": min_d.strftime('%Y-%m-%d'),
            "max": max_d.strftime('%Y-%m-%d'),
            "days": (max_d - min_d).days + 1
        }

    sessions[session_id] = session

    return {
        "session_id": session_id,
        "files_uploaded": list(session["files"].keys()),
        "detected_info": detected_info,
        "date_range": session["date_range"]
    }

# ============================
# DISTRIBUTOR LIST
# ============================
@api_router.get("/session/{session_id}/distributors")
async def get_distributors(session_id: str):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    session = sessions[session_id]
    files = session["files"]
    col_maps = session["col_maps"]
    dist_data: Dict[str, Dict] = {}

    # Primary source: Stock Report
    if "stock_report" in files:
        df = files["stock_report"]["df"].copy()
        m = col_maps["stock_report"]

        num_cols = ['opening_qty_std', 'closing_qty_std', 'primary_qty_std',
                    'secondary_qty_std', 'actual_secondary_qty_std', 'velocity',
                    'stock_days', 'primary_value', 'secondary_value',
                    'opening_value', 'closing_value']

        for key in num_cols:
            col = m.get(key)
            if col and col in df.columns:
                df[col] = to_num(df[col])

        dist_id_col = m.get('dist_id')
        dist_name_col = m.get('dist_name')
        dc = dist_name_col or dist_id_col
        if not dc or dc not in df.columns:
            dc = None

        if dc:
            grp_cols = list({c for c in [dist_id_col, dist_name_col] if c and c in df.columns})
            if not grp_cols:
                grp_cols = [dc]

            agg = {}
            for key in num_cols:
                col = m.get(key)
                if col and col in df.columns:
                    agg[col] = 'sum' if 'velocity' not in key and 'stock_days' not in key else 'mean'

            vel_col = m.get('velocity')
            sd_col = m.get('stock_days')
            if vel_col and vel_col in df.columns:
                agg[vel_col] = 'mean'
            if sd_col and sd_col in df.columns:
                agg[sd_col] = 'mean'

            if agg:
                grouped = df.groupby(grp_cols, dropna=False).agg(agg).reset_index()
                meta = df.groupby(grp_cols, dropna=False).first().reset_index()

                name_col_idx = grp_cols.index(dist_name_col) if dist_name_col in grp_cols else -1
                id_col_idx = grp_cols.index(dist_id_col) if dist_id_col and dist_id_col in grp_cols else -1

                for i, row in grouped.iterrows():
                    name = str(row[grp_cols[name_col_idx]]) if name_col_idx >= 0 else str(row[grp_cols[0]])
                    did = str(row[grp_cols[id_col_idx]]) if id_col_idx >= 0 else name
                    meta_row = meta.iloc[i] if i < len(meta) else row

                    op = safe_float(row.get(m.get('opening_qty_std'), 0))
                    cl = safe_float(row.get(m.get('closing_qty_std'), 0))
                    pri = safe_float(row.get(m.get('primary_qty_std'), 0))
                    sec = safe_float(row.get(m.get('secondary_qty_std'), 0))
                    actual_sec = safe_float(row.get(m.get('actual_secondary_qty_std'), 0))
                    vel = safe_float(row.get(m.get('velocity'), 0))
                    sd = safe_float(row.get(m.get('stock_days'), 0))
                    current = cl if cl > 0 else max(0, op + pri - sec)

                    dist_data[name] = {
                        'dist_name': name,
                        'dist_id': did,
                        'zone': safe_str(meta_row.get(m.get('zone'), '')) if m.get('zone') and m.get('zone') in meta.columns else '',
                        'region': safe_str(meta_row.get(m.get('region'), '')) if m.get('region') and m.get('region') in meta.columns else '',
                        'super_name': safe_str(meta_row.get(m.get('super_name'), '')) if m.get('super_name') and m.get('super_name') in meta.columns else '',
                        'ase': safe_str(meta_row.get(m.get('ase'), '')) if m.get('ase') and m.get('ase') in meta.columns else '',
                        'so': safe_str(meta_row.get(m.get('so'), '')) if m.get('so') and m.get('so') in meta.columns else '',
                        'opening_stock': round(op, 2),
                        'closing_stock': round(cl, 2),
                        'current_stock': round(current, 2),
                        'primary_qty': round(pri, 2),
                        'primary_value': round(safe_float(row.get(m.get('primary_value'), 0)), 2),
                        'secondary_qty': round(sec, 2),
                        'actual_secondary_qty': round(actual_sec, 2),
                        'secondary_value': round(safe_float(row.get(m.get('secondary_value'), 0)), 2),
                        'velocity': round(vel, 2),
                        'stock_days': round(min(sd, 999), 1),
                        'stock_status': get_stock_status(min(sd, 999)),
                        'primary_qty_mtd': round(pri, 2),
                        'primary_value_mtd': round(safe_float(row.get(m.get('primary_value'), 0)), 2),
                    }

    # Enrich with Primary Sales data
    if "primary_sales" in files:
        df = files["primary_sales"]["df"].copy()
        m = col_maps["primary_sales"]
        dist_col = m.get('dist_name') or m.get('dist_id')
        qty_col = m.get('qty_std')
        val_col = m.get('net_value')

        if dist_col and dist_col in df.columns:
            if qty_col and qty_col in df.columns:
                df[qty_col] = to_num(df[qty_col])
            if val_col and val_col in df.columns:
                df[val_col] = to_num(df[val_col])

            grp_agg = {}
            if qty_col and qty_col in df.columns:
                grp_agg[qty_col] = 'sum'
            if val_col and val_col in df.columns:
                grp_agg[val_col] = 'sum'

            if grp_agg:
                grpd = df.groupby(dist_col, dropna=False).agg(grp_agg).reset_index()
                for _, row in grpd.iterrows():
                    name = str(row[dist_col])
                    pq = safe_float(row.get(qty_col, 0)) if qty_col else 0
                    pv = safe_float(row.get(val_col, 0)) if val_col else 0
                    if name in dist_data:
                        dist_data[name]['primary_qty_mtd'] = round(pq, 2)
                        dist_data[name]['primary_value_mtd'] = round(pv, 2)
                    else:
                        dist_data[name] = {
                            'dist_name': name, 'dist_id': name,
                            'zone': '', 'region': '', 'super_name': '', 'ase': '', 'so': '',
                            'opening_stock': 0, 'closing_stock': 0, 'current_stock': 0,
                            'primary_qty': round(pq, 2), 'primary_value': round(pv, 2),
                            'secondary_qty': 0, 'actual_secondary_qty': 0, 'secondary_value': 0,
                            'velocity': 0, 'stock_days': 0, 'stock_status': 'normal',
                            'primary_qty_mtd': round(pq, 2), 'primary_value_mtd': round(pv, 2),
                        }

    dists = sorted(list(dist_data.values()), key=lambda x: x.get('primary_qty_mtd', 0), reverse=True)
    total_dists = len(dists)
    
    summary = {
        'total_distributors': total_dists,
        'total_primary_qty': round(sum(d.get('primary_qty_mtd', 0) for d in dists), 2),
        'total_primary_value': round(sum(d.get('primary_value_mtd', 0) for d in dists), 2),
        'total_secondary_qty': round(sum(d.get('secondary_qty', 0) for d in dists), 2),
        'total_secondary_value': round(sum(d.get('secondary_value', 0) for d in dists), 2),
        'total_opening_stock': round(sum(d.get('opening_stock', 0) for d in dists), 2),
        'total_closing_stock': round(sum(d.get('closing_stock', 0) for d in dists), 2),
        'avg_doh': round(sum(d.get('stock_days', 0) for d in dists) / max(total_dists, 1), 1),
        'critical_count': sum(1 for d in dists if d.get('stock_status') in ['critical', 'out_of_stock']),
        'overstock_count': sum(1 for d in dists if d.get('stock_status') in ['overstock', 'high']),
        'healthy_count': sum(1 for d in dists if d.get('stock_status') == 'normal'),
    }

    return {
        "distributors": dists,
        "summary": summary,
        "date_range": session.get("date_range"),
        "files_uploaded": list(session["files"].keys())
    }

async def _get_distributor_detail(session_id: str, dist_name: str):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    dist_name = unquote(dist_name)
    session = sessions[session_id]
    files = session["files"]
    col_maps = session["col_maps"]

    result = {
        "dist_name": dist_name,
        "info": {},
        "kpis": {},
        "daily_trend": [],
        "category_breakdown": [],
        "stock_flow": {}
    }

    if "stock_report" in files:
        df = files["stock_report"]["df"].copy()
        m = col_maps["stock_report"]
        dist_col = m.get('dist_name') or m.get('dist_id')

        if dist_col and dist_col in df.columns:
            dist_df = filter_dist_fuzzy(df, dist_col, dist_name)

            if len(dist_df) == 0:
                dist_df = df[df[dist_col].astype(str).str.lower().str.contains(dist_name[:5].lower(), na=False)]

            if len(dist_df) > 0:
                num_keys = ['opening_qty_std', 'closing_qty_std', 'primary_qty_std',
                            'secondary_qty_std', 'actual_secondary_qty_std',
                            'primary_value', 'secondary_value', 'opening_value', 'closing_value']
                for key in num_keys:
                    col = m.get(key)
                    if col and col in dist_df.columns:
                        dist_df[col] = to_num(dist_df[col])

                for key, label in [
                    ('opening_qty_std', 'opening_stock'),
                    ('closing_qty_std', 'closing_stock'),
                    ('primary_qty_std', 'primary_qty'),
                    ('secondary_qty_std', 'secondary_qty'),
                    ('actual_secondary_qty_std', 'actual_secondary_qty'),
                    ('primary_value', 'primary_value'),
                    ('secondary_value', 'secondary_value'),
                    ('opening_value', 'opening_value'),
                    ('closing_value', 'closing_value'),
                ]:
                    col = m.get(key)
                    if col and col in dist_df.columns:
                        result["kpis"][label] = round(float(dist_df[col].sum()), 2)

                for key, label in [('velocity', 'velocity'), ('stock_days', 'stock_days')]:
                    col = m.get(key)
                    if col and col in dist_df.columns:
                        result["kpis"][label] = round(float(to_num(dist_df[col]).mean()), 2)

                first = dist_df.iloc[0]
                info_fields = {'zone': 'zone', 'region': 'region', 'super_name': 'super_stockist',
                               'ase': 'ase', 'so': 'so', 'asm': 'asm', 'gm': 'gm'}
                for key, label in info_fields.items():
                    col = m.get(key)
                    if col and col in dist_df.columns:
                        result["info"][label] = safe_str(first.get(col, ''))

                op = result["kpis"].get('opening_stock', 0)
                cl = result["kpis"].get('closing_stock', 0)
                pri = result["kpis"].get('primary_qty', 0)
                sec = result["kpis"].get('secondary_qty', 0)
                current = cl if cl > 0 else max(0, op + pri - sec)
                result["kpis"]["current_stock"] = round(current, 2)
                result["kpis"]["stock_status"] = get_stock_status(result["kpis"].get('stock_days', 0))

                result["stock_flow"] = {
                    "opening": round(op, 2),
                    "primary_in": round(pri, 2),
                    "secondary_out": round(sec, 2),
                    "closing": round(cl, 2),
                    "current": round(current, 2)
                }

                # SKU count
                sku_col = m.get('sku_id') or m.get('sku_name')
                if sku_col and sku_col in dist_df.columns:
                    result["kpis"]["total_skus"] = int(dist_df[sku_col].nunique())

                # Category breakdown
                cat_col = m.get('category')
                qty_col = m.get('secondary_qty_std') or m.get('primary_qty_std')
                if cat_col and cat_col in dist_df.columns and qty_col and qty_col in dist_df.columns:
                    cat_df = dist_df.groupby(cat_col)[qty_col].sum().reset_index()
                    cat_df.columns = ['name', 'value']
                    cat_df = cat_df[cat_df['value'] > 0].sort_values('value', ascending=False).head(12)
                    result["category_breakdown"] = df_to_records(cat_df)

    # Daily trend from Primary Sales
    if "primary_sales" in files:
        df = files["primary_sales"]["df"].copy()
        m = col_maps["primary_sales"]
        dist_col = m.get('dist_name') or m.get('dist_id')
        date_col = m.get('date')
        qty_col = m.get('qty_std')

        if dist_col and dist_col in df.columns:
            p_df = filter_dist_fuzzy(df, dist_col, dist_name)
            if len(p_df) > 0 and date_col and date_col in p_df.columns:
                p_df = p_df.copy()
                p_df[date_col] = pd.to_datetime(p_df[date_col], errors='coerce')
                p_df = p_df.dropna(subset=[date_col])
                if len(p_df) > 0 and qty_col and qty_col in p_df.columns:
                    p_df[qty_col] = to_num(p_df[qty_col])
                    daily = p_df.groupby(p_df[date_col].dt.date)[qty_col].sum().reset_index()
                    result["daily_trend"] = [{"date": str(r.iloc[0]), "primary": round(float(r.iloc[1]), 2), "secondary": 0} for _, r in daily.iterrows()]

    # Merge secondary into daily trend
    if "secondary_sales" in files:
        df = files["secondary_sales"]["df"].copy()
        m = col_maps["secondary_sales"]
        dist_col = m.get('dist_name') or m.get('dist_id')
        date_col = m.get('date')
        qty_col = m.get('qty_std')

        if dist_col and dist_col in df.columns:
            s_df = filter_dist_fuzzy(df, dist_col, dist_name)
            if len(s_df) > 0 and date_col and date_col in s_df.columns:
                s_df = s_df.copy()
                s_df[date_col] = pd.to_datetime(s_df[date_col], errors='coerce')
                s_df = s_df.dropna(subset=[date_col])
                if len(s_df) > 0 and qty_col and qty_col in s_df.columns:
                    s_df[qty_col] = to_num(s_df[qty_col])
                    daily_sec = s_df.groupby(s_df[date_col].dt.date)[qty_col].sum().to_dict()
                    existing = {r['date'] for r in result["daily_trend"]}
                    for d, v in daily_sec.items():
                        ds = str(d)
                        if ds in existing:
                            for r in result["daily_trend"]:
                                if r['date'] == ds:
                                    r['secondary'] = round(float(v), 2)
                        else:
                            result["daily_trend"].append({"date": ds, "primary": 0, "secondary": round(float(v), 2)})
                    result["daily_trend"] = sorted(result["daily_trend"], key=lambda x: x['date'])

    return result

# ============================
# SKU TABLE FOR DISTRIBUTOR
# ============================
@api_router.get("/session/{session_id}/distributor/{dist_name:path}/skus")
async def get_distributor_skus(session_id: str, dist_name: str):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    dist_name = unquote(dist_name)
    session = sessions[session_id]
    files = session["files"]
    col_maps = session["col_maps"]
    skus: Dict[str, Dict] = {}

    if "stock_report" in files:
        df = files["stock_report"]["df"].copy()
        m = col_maps["stock_report"]
        dist_col = m.get('dist_name') or m.get('dist_id')

        if dist_col and dist_col in df.columns:
            dist_df = filter_dist_fuzzy(df, dist_col, dist_name)

            num_keys = ['opening_qty_std', 'closing_qty_std', 'primary_qty_std',
                        'secondary_qty_std', 'actual_secondary_qty_std',
                        'primary_value', 'secondary_value', 'velocity', 'stock_days']
            for key in num_keys:
                col = m.get(key)
                if col and col in dist_df.columns:
                    dist_df[col] = to_num(dist_df[col])

            sku_id_col = m.get('sku_id')
            sku_name_col = m.get('sku_name')
            cat_col = m.get('category')
            sub_cat_col = m.get('sub_category')
            div_col = m.get('division')

            for _, row in dist_df.iterrows():
                sku_key = str(row.get(sku_id_col, '')) if sku_id_col and sku_id_col in dist_df.columns else ''
                sku_nm = str(row.get(sku_name_col, '')) if sku_name_col and sku_name_col in dist_df.columns else sku_key
                if not sku_key:
                    sku_key = sku_nm
                if not sku_key:
                    continue

                op = safe_float(row.get(m.get('opening_qty_std'), 0)) if m.get('opening_qty_std') else 0
                cl = safe_float(row.get(m.get('closing_qty_std'), 0)) if m.get('closing_qty_std') else 0
                pri = safe_float(row.get(m.get('primary_qty_std'), 0)) if m.get('primary_qty_std') else 0
                sec = safe_float(row.get(m.get('secondary_qty_std'), 0)) if m.get('secondary_qty_std') else 0
                act_sec = safe_float(row.get(m.get('actual_secondary_qty_std'), 0)) if m.get('actual_secondary_qty_std') else 0
                vel = safe_float(row.get(m.get('velocity'), 0)) if m.get('velocity') else 0
                sd = safe_float(row.get(m.get('stock_days'), 0)) if m.get('stock_days') else 0
                current = cl if cl > 0 else max(0, op + pri - sec)

                skus[sku_key] = {
                    'sku_id': sku_key,
                    'sku_name': sku_nm,
                    'category': safe_str(row.get(cat_col, '')) if cat_col and cat_col in dist_df.columns else '',
                    'sub_category': safe_str(row.get(sub_cat_col, '')) if sub_cat_col and sub_cat_col in dist_df.columns else '',
                    'division': safe_str(row.get(div_col, '')) if div_col and div_col in dist_df.columns else '',
                    'opening_stock': round(op, 2),
                    'closing_stock': round(cl, 2),
                    'current_stock': round(current, 2),
                    'primary_qty': round(pri, 2),
                    'primary_mtd': round(pri, 2),
                    'secondary_qty': round(sec, 2),
                    'actual_secondary_qty': round(act_sec, 2),
                    'primary_value': round(safe_float(row.get(m.get('primary_value'), 0)) if m.get('primary_value') else 0, 2),
                    'secondary_value': round(safe_float(row.get(m.get('secondary_value'), 0)) if m.get('secondary_value') else 0, 2),
                    'velocity': round(vel, 2),
                    'stock_days': round(sd, 1),
                    'stock_status': get_stock_status(sd),
                }

    # Enrich primary MTD from primary sales file
    if "primary_sales" in files:
        df = files["primary_sales"]["df"].copy()
        m = col_maps["primary_sales"]
        dist_col = m.get('dist_name') or m.get('dist_id')
        sku_id_col = m.get('sku_id')
        sku_name_col = m.get('sku_name')
        qty_col = m.get('qty_std')
        val_col = m.get('net_value')

        if dist_col and dist_col in df.columns:
            p_df = filter_dist_fuzzy(df, dist_col, dist_name)
            if len(p_df) > 0:
                if qty_col and qty_col in p_df.columns:
                    p_df[qty_col] = to_num(p_df[qty_col])
                sku_col = sku_id_col if sku_id_col and sku_id_col in p_df.columns else sku_name_col
                if sku_col and sku_col in p_df.columns and qty_col and qty_col in p_df.columns:
                    agg = {qty_col: 'sum'}
                    if val_col and val_col in p_df.columns:
                        p_df[val_col] = to_num(p_df[val_col])
                        agg[val_col] = 'sum'
                    sku_grp = p_df.groupby(sku_col).agg(agg).reset_index()
                    for _, row in sku_grp.iterrows():
                        sk = str(row[sku_col])
                        pq = safe_float(row.get(qty_col, 0))
                        pv = safe_float(row.get(val_col, 0)) if val_col else 0
                        if sk in skus:
                            skus[sk]['primary_mtd'] = round(pq, 2)
                        else:
                            skus[sk] = {
                                'sku_id': sk, 'sku_name': sk,
                                'category': '', 'sub_category': '', 'division': '',
                                'opening_stock': 0, 'closing_stock': 0, 'current_stock': 0,
                                'primary_qty': round(pq, 2), 'primary_mtd': round(pq, 2),
                                'secondary_qty': 0, 'actual_secondary_qty': 0,
                                'primary_value': round(pv, 2), 'secondary_value': 0,
                                'velocity': 0, 'stock_days': 0, 'stock_status': 'normal',
                            }

    sku_list = sorted(list(skus.values()), key=lambda x: x.get('primary_mtd', 0) + x.get('primary_qty', 0), reverse=True)
    return {"skus": sku_list, "total_skus": len(sku_list)}

# ============================
# ORDER TIMELINE
# ============================
@api_router.get("/session/{session_id}/distributor/{dist_name:path}/timeline")
async def get_order_timeline(session_id: str, dist_name: str):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    dist_name = unquote(dist_name)
    session = sessions[session_id]
    files = session["files"]
    col_maps = session["col_maps"]

    if "primary_sales" not in files:
        return {"orders": [], "message": "No primary sales data uploaded", "total_orders": 0, "total_qty": 0, "total_value": 0}

    df = files["primary_sales"]["df"].copy()
    m = col_maps["primary_sales"]
    dist_col = m.get('dist_name') or m.get('dist_id')
    order_col = m.get('order_id')
    date_col = m.get('date')
    sku_name_col = m.get('sku_name')
    qty_col = m.get('qty_std')
    val_col = m.get('net_value')
    cat_col = m.get('category')

    if not dist_col or dist_col not in df.columns:
        return {"orders": [], "message": "Distributor column not found", "total_orders": 0, "total_qty": 0, "total_value": 0}

    p_df = filter_dist_fuzzy(df, dist_col, dist_name)
    if len(p_df) == 0:
        return {"orders": [], "message": f"No orders for: {dist_name}", "total_orders": 0, "total_qty": 0, "total_value": 0}

    if date_col and date_col in p_df.columns:
        p_df[date_col] = pd.to_datetime(p_df[date_col], errors='coerce')
    if qty_col and qty_col in p_df.columns:
        p_df[qty_col] = to_num(p_df[qty_col])
    if val_col and val_col in p_df.columns:
        p_df[val_col] = to_num(p_df[val_col])

    orders = []
    group_col = order_col if order_col and order_col in p_df.columns else None

    if group_col:
        for oid, grp in p_df.groupby(group_col):
            products = []
            if sku_name_col and sku_name_col in grp.columns:
                for _, r in grp.iterrows():
                    products.append({
                        'sku': str(r.get(sku_name_col, '')),
                        'qty': round(safe_float(r.get(qty_col, 0)) if qty_col else 0, 2),
                        'value': round(safe_float(r.get(val_col, 0)) if val_col else 0, 2),
                        'category': str(r.get(cat_col, '')) if cat_col and cat_col in grp.columns else '',
                    })

            odate = None
            if date_col and date_col in grp.columns:
                dates = grp[date_col].dropna()
                if len(dates) > 0:
                    dt = dates.iloc[0]
                    odate = str(dt.date()) if hasattr(dt, 'date') else str(dt)

            total_qty = sum(p['qty'] for p in products)
            total_val = sum(p['value'] for p in products)
            orders.append({
                'order_id': str(oid),
                'date': odate,
                'total_qty': round(total_qty, 2),
                'total_value': round(total_val, 2),
                'products': products[:15],
                'product_count': len(products),
            })
    elif date_col and date_col in p_df.columns:
        p_df_valid = p_df.dropna(subset=[date_col])
        if len(p_df_valid) > 0:
            for d, grp in p_df_valid.groupby(p_df_valid[date_col].dt.date):
                products = []
                if sku_name_col and sku_name_col in grp.columns:
                    for _, r in grp.iterrows():
                        products.append({
                            'sku': str(r.get(sku_name_col, '')),
                            'qty': round(safe_float(r.get(qty_col, 0)) if qty_col else 0, 2),
                            'value': round(safe_float(r.get(val_col, 0)) if val_col else 0, 2),
                            'category': str(r.get(cat_col, '')) if cat_col and cat_col in grp.columns else '',
                        })
                orders.append({
                    'order_id': f'DAY-{d}', 'date': str(d),
                    'total_qty': round(sum(p['qty'] for p in products), 2),
                    'total_value': round(sum(p['value'] for p in products), 2),
                    'products': products[:15],
                    'product_count': len(products),
                })

    orders = sorted(orders, key=lambda x: x['date'] or '', reverse=True)[:60]
    return {
        "orders": orders,
        "total_orders": len(orders),
        "total_qty": round(sum(o['total_qty'] for o in orders), 2),
        "total_value": round(sum(o['total_value'] for o in orders), 2),
    }

# ============================
# AI RECOMMENDATION
# ============================
@api_router.get("/session/{session_id}/distributor/{dist_name:path}/recommendation")
async def get_recommendation(session_id: str, dist_name: str):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    dist_name = unquote(dist_name)
    session = sessions[session_id]
    files = session["files"]
    col_maps = session["col_maps"]

    metrics = {'stock_days': 0, 'velocity': 0, 'primary_qty': 0, 'secondary_qty': 0,
               'opening_stock': 0, 'closing_stock': 0, 'total_skus': 0, 'zero_sec_skus': 0}

    if "stock_report" in files:
        df = files["stock_report"]["df"].copy()
        m = col_maps["stock_report"]
        dist_col = m.get('dist_name') or m.get('dist_id')
        if dist_col and dist_col in df.columns:
            dist_df = filter_dist_fuzzy(df, dist_col, dist_name)
            for key in ['opening_qty_std', 'closing_qty_std', 'primary_qty_std',
                        'secondary_qty_std', 'velocity', 'stock_days']:
                col = m.get(key)
                if col and col in dist_df.columns:
                    vals = to_num(dist_df[col])
                    label_map = {
                        'opening_qty_std': 'opening_stock', 'closing_qty_std': 'closing_stock',
                        'primary_qty_std': 'primary_qty', 'secondary_qty_std': 'secondary_qty',
                        'velocity': 'velocity', 'stock_days': 'stock_days'
                    }
                    lbl = label_map[key]
                    metrics[lbl] = float(vals.mean() if 'velocity' in key or 'stock_days' in key else vals.sum())

            sku_col = m.get('sku_id') or m.get('sku_name')
            sec_col = m.get('secondary_qty_std') or m.get('actual_secondary_qty_std')
            if sku_col and sku_col in dist_df.columns:
                metrics['total_skus'] = int(dist_df[sku_col].nunique())
            if sec_col and sec_col in dist_df.columns:
                metrics['zero_sec_skus'] = int((to_num(dist_df[sec_col]) == 0).sum())

    recs = []
    insights = []
    score = 70

    sd = metrics['stock_days']
    vel = metrics['velocity']
    pri = metrics['primary_qty']
    sec = metrics['secondary_qty']
    op = metrics['opening_stock']
    cl = metrics['closing_stock']

    if sd <= 0:
        recs.append({"type": "stock", "priority": "critical", "message": "STOCKOUT: No stock recorded. Verify inventory data or place emergency order.", "action": "Immediate action required."})
        score -= 35
    elif sd < 7:
        recs.append({"type": "stock", "priority": "critical", "message": f"Stockout in {sd:.0f} days! Replenishment order must be placed TODAY.", "action": "Emergency replenishment required."})
        score -= 25
    elif sd < 15:
        recs.append({"type": "stock", "priority": "high", "message": f"Low stock: {sd:.0f} days remaining. Order within 3-4 days to avoid disruption.", "action": "Initiate replenishment this week."})
        score -= 12
    elif sd > 60:
        recs.append({"type": "stock", "priority": "medium", "message": f"Overstock: {sd:.0f} days on hand. Capital tied up unnecessarily.", "action": "Drive secondary offtake. Consider redistribution of non-moving SKUs."})
        score -= 10
    elif sd > 45:
        recs.append({"type": "stock", "priority": "low", "message": f"Stock slightly elevated at {sd:.0f} days. Push secondary sales.", "action": "Increase market coverage to reduce stock days."})
        score -= 5
    else:
        recs.append({"type": "stock", "priority": "positive", "message": f"Stock health optimal: {sd:.0f} days of inventory. Well managed!", "action": "Maintain current replenishment frequency."})
        score += 8

    if pri > 0 and sec > 0:
        ratio = sec / pri
        if ratio < 0.4:
            recs.append({"type": "sales", "priority": "critical", "message": f"Critical secondary gap: secondary is only {ratio*100:.0f}% of primary loading. Stock building at distributor.", "action": "Immediate retailer push. Review beat coverage and market execution."})
            score -= 20
        elif ratio < 0.65:
            recs.append({"type": "sales", "priority": "high", "message": f"Secondary underperforming at {ratio*100:.0f}% of primary. Significant sell-through gap.", "action": "Focus on high-inventory SKUs for secondary offtake push."})
            score -= 12
        elif ratio < 0.85:
            recs.append({"type": "sales", "priority": "medium", "message": f"Secondary at {ratio*100:.0f}% of primary — moderate gap. Monitor closely.", "action": "Encourage field team to improve beat productivity."})
            score -= 5
        elif ratio > 1.1:
            recs.append({"type": "sales", "priority": "positive", "message": f"Excellent market pull! Secondary ({ratio*100:.0f}% of primary) — strong consumer demand.", "action": "Consider increasing primary to capitalize on demand."})
            score += 10
        else:
            recs.append({"type": "sales", "priority": "positive", "message": f"Good primary-secondary alignment at {ratio*100:.0f}%.", "action": "Maintain current sales cadence."})
            score += 5
    elif pri > 0 and sec == 0:
        recs.append({"type": "sales", "priority": "critical", "message": "Zero secondary sales recorded. Market not active or data not yet captured.", "action": "Verify secondary data capture. Check market activity status."})
        score -= 20

    if op > 0 and cl > 0:
        change_pct = ((cl - op) / op) * 100
        if change_pct > 25:
            insights.append(f"Stock grew {change_pct:.0f}% this period — inventory building up, review ordering pattern.")
        elif change_pct < -30:
            insights.append(f"Stock depleted {abs(change_pct):.0f}% — strong market movement, monitor for stockout risk.")
        else:
            insights.append(f"Net stock change: {change_pct:+.0f}% — within normal operational range.")

    if vel > 0:
        insights.append(f"Average daily velocity: {vel:.1f} std units/day across all SKUs.")
    if metrics['total_skus'] > 0 and metrics['zero_sec_skus'] > 0:
        pct = (metrics['zero_sec_skus'] / metrics['total_skus']) * 100
        insights.append(f"{metrics['zero_sec_skus']} of {metrics['total_skus']} SKUs ({pct:.0f}%) have zero secondary — focus on activation.")
        if pct > 40:
            score -= 8

    score = max(0, min(100, score))
    if score >= 80:
        health, label = "healthy", "Healthy Distributor"
    elif score >= 60:
        health, label = "caution", "Needs Attention"
    elif score >= 40:
        health, label = "warning", "Performance Warning"
    else:
        health, label = "critical", "Critical — Immediate Action"

    return {
        "overall_health": health, "health_label": label,
        "score": score, "dist_name": dist_name,
        "metrics": {k: round(v, 2) for k, v in metrics.items()},
        "recommendations": recs,
        "insights": insights
    }

# ============================
# DISTRIBUTOR DETAIL (registered AFTER sub-routes so they take priority)
# ============================
@api_router.get("/session/{session_id}/distributor/{dist_name:path}")
async def get_distributor_detail(session_id: str, dist_name: str):
    return await _get_distributor_detail(session_id, dist_name)

# ============================
# COLUMNS INFO
# ============================
@api_router.get("/session/{session_id}/columns")
async def get_columns(session_id: str):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")
    session = sessions[session_id]
    return {
        "col_maps": {ft: {k: v for k, v in m.items() if v} for ft, m in session["col_maps"].items()},
        "files": {ft: {"rows": info["rows"], "columns": info["columns"], "filename": info["filename"]} for ft, info in session["files"].items()},
        "date_range": session.get("date_range")
    }

@api_router.get("/health")
async def health_check():
    return {"status": "ok", "active_sessions": len(sessions)}

app.include_router(api_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
