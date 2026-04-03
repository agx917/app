from fastapi import FastAPI, APIRouter, UploadFile, File, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
import os, logging, uuid, io
from datetime import datetime, timezone
from typing import Dict, List, Optional
import pandas as pd
import numpy as np
from pathlib import Path
from urllib.parse import unquote

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

app = FastAPI()
api_router = APIRouter(prefix="/api")
sessions: Dict[str, Dict] = {}
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ============================
# NORMALIZE — handles \n, \r, \t, spaces, parens
# ============================
def normalize(s: str) -> str:
    return (str(s).lower().strip()
            .replace('\n', '').replace('\r', '').replace('\t', '')
            .replace(' ', '').replace('(', '').replace(')', '')
            .replace('_', '').replace('-', '').replace('/', ''))

def fuzzy_find(df_cols: List[str], *patterns: str) -> Optional[str]:
    norm_map = {normalize(c): c for c in df_cols}
    for pattern in patterns:
        np_ = normalize(pattern)
        if np_ in norm_map:
            return norm_map[np_]
    for pattern in patterns:
        np_ = normalize(pattern)
        if len(np_) > 4:
            for nc, orig in norm_map.items():
                if np_ in nc:
                    return orig
    return None

# ============================
# SMART FILE READER — auto header-row detection
# ============================
HEADER_KW = ['distributor', 'product', 'order', 'date', 'qty', 'value',
             'stock', 'zone', 'region', 'state', 'primary', 'secondary', 'erp']

def read_file_smart(content: bytes, filename: str) -> pd.DataFrame:
    fn = filename.lower()
    if fn.endswith('.csv'):
        df = pd.read_csv(io.BytesIO(content))
        df.columns = [str(c).strip() for c in df.columns]
        return df.dropna(how='all')

    engine = 'xlrd' if fn.endswith('.xls') else 'openpyxl'
    best_row, best_score = 0, -1

    for hr in range(0, 5):
        try:
            buf = io.BytesIO(content)
            df_test = pd.read_excel(buf, header=hr, engine=engine, nrows=3)
            cols = [str(c).lower().strip() for c in df_test.columns]
            unnamed_pct = sum(1 for c in cols if 'unnamed' in c or c in ('nan', '')) / max(len(cols), 1)
            if unnamed_pct > 0.55:
                continue
            score = sum(1 for c in cols for kw in HEADER_KW if kw in c) * (1.0 - unnamed_pct)
            if score > best_score:
                best_score, best_row = score, hr
        except Exception:
            pass

    buf = io.BytesIO(content)
    df = pd.read_excel(buf, header=best_row, engine=engine)
    df.columns = [str(c).strip() for c in df.columns]
    df = df.dropna(how='all')

    # Remove embedded duplicate header rows (where first col value == col name)
    if len(df.columns) > 0:
        fc = df.columns[0]
        mask = df[fc].astype(str).str.strip().str.lower() == fc.strip().lower()
        df = df[~mask]
        df = df[~df[fc].astype(str).str.strip().str.lower().isin(['nan', 'none', ''])]

    return df.reset_index(drop=True)

# ============================
# COLUMN MAPS
# ============================
def get_primary_col_map(df: pd.DataFrame) -> Dict:
    c = list(df.columns)
    return {
        'date':       fuzzy_find(c, 'Date', 'Date Time', 'DateTime', 'OrderDate'),
        'order_id':   fuzzy_find(c, 'Order Id', 'OrderId'),
        'dist_id':    fuzzy_find(c, 'Distributor ErpId', 'DistributorErpId'),
        'dist_name':  fuzzy_find(c, 'Distributor', 'DistributorName'),
        'super_id':   fuzzy_find(c, 'Super Stockist ErpId', 'SuperStockistErpId'),
        'super_name': fuzzy_find(c, 'SuperStockist Name', 'SuperStockistName'),
        'sku_id':     fuzzy_find(c, 'Product ErpId', 'ProductErpId'),
        'sku_name':   fuzzy_find(c, 'Product', 'ProductName'),
        'qty_std':    fuzzy_find(c, 'Qty( StdUnit )', 'Qty ( StdUnit )', 'QtyStdUnit'),
        'qty_unit':   fuzzy_find(c, 'Qty( Unit )', 'Qty ( Unit )'),
        'net_value':  fuzzy_find(c, 'Net Order Value', 'NetOrderValue', 'Order Value'),
        'category':   fuzzy_find(c, 'PrimaryCategory', 'Primary Category'),
        'sub_category': fuzzy_find(c, 'SecondaryCategory', 'Secondary Category'),
        'division':   fuzzy_find(c, 'Product Division', 'ProductDivision'),
        'zone':       fuzzy_find(c, 'Zone'),
        'region':     fuzzy_find(c, 'Region'),
        'district':   fuzzy_find(c, 'District'),
        'dist_type':  fuzzy_find(c, 'Distributor Type', 'DistributorType'),
        'dist_location': fuzzy_find(c, 'Distributor Location', 'DistributorLocation'),
    }

def get_secondary_col_map(df: pd.DataFrame) -> Dict:
    c = list(df.columns)
    return {
        'date':       fuzzy_find(c, 'Order Date', 'OrderDate', 'Date'),
        'order_id':   fuzzy_find(c, 'Order No', 'OrderNo', 'Order Id'),
        'dist_id':    fuzzy_find(c, 'Distributor Erp Id', 'Distributor ErpId', 'DistributorErpId'),
        'dist_name':  fuzzy_find(c, 'Distributor', 'DistributorName'),
        'super_id':   fuzzy_find(c, 'SuperStockist ErpId', 'SuperStockistErpId'),
        'super_name': fuzzy_find(c, 'SuperStockist', 'SuperStockistName'),
        'sku_id':     fuzzy_find(c, 'Product ErpId', 'ProductErpId'),
        'sku_name':   fuzzy_find(c, 'Product', 'ProductName'),
        'qty_std':    fuzzy_find(c, 'Qty ( StdUnit )', 'Qty( StdUnit )', 'QtyStdUnit'),
        'qty_unit':   fuzzy_find(c, 'Qty ( Unit )', 'Qty( Unit )'),
        'net_value':  fuzzy_find(c, 'Sale Value', 'SaleValue', 'Net Value'),
        'stdunit_price': fuzzy_find(c, 'StdUnit Price', 'StdUnitPrice'),
        'category':   fuzzy_find(c, 'PrimaryCategory', 'Primary Category'),
        'sub_category': fuzzy_find(c, 'SecondaryCategory', 'Secondary Category'),
        'division':   fuzzy_find(c, 'ProductDivision', 'Product Division'),
        'beat':       fuzzy_find(c, 'Beat'),
        'territory':  fuzzy_find(c, 'Territory', 'Territory Actual'),
        'outlet_id':  fuzzy_find(c, 'Outlet Erp Id', 'OutletErpId'),
        'outlet_name': fuzzy_find(c, 'Outlet Name', 'OutletName'),
        'zone':       fuzzy_find(c, 'Zone'),
        'region':     fuzzy_find(c, 'Region'),
        'state':      fuzzy_find(c, 'Distributor State', 'State'),
    }

def get_stock_col_map(df: pd.DataFrame) -> Dict:
    """
    KEY BUSINESS LOGIC: This file is PREVIOUS month's stock report.
    → We treat its CLOSING STOCK as current month's OPENING STOCK.
    Formula: Current Stock = Closing(prev) + Primary(current) - Secondary(current)
    """
    c = list(df.columns)
    return {
        'dist_id':    fuzzy_find(c, 'Distributor ErpId', 'DistributorErpId'),
        'dist_name':  fuzzy_find(c, 'Distributor Name', 'DistributorName', 'Distributor'),
        'super_id':   fuzzy_find(c, 'SuperStockist ErpId', 'SuperStockistErpId'),
        'super_name': fuzzy_find(c, 'SuperStockist Name', 'SuperStockistName'),
        'sku_id':     fuzzy_find(c, 'Product ErpId', 'ProductErpId'),
        'sku_name':   fuzzy_find(c, 'Product', 'ProductName'),
        # CLOSING stock of prev month = OPENING for current calculations
        'opening_qty_std':   fuzzy_find(c, 'Closing Stock Qty ( StdUnit )', 'ClosingStockQtyStdUnit'),
        'opening_qty_unit':  fuzzy_find(c, 'Closing Stock Qty ( Unit )', 'ClosingStockQtyUnit'),
        'opening_value':     fuzzy_find(c, 'Closing Stock Value', 'ClosingStockValue'),
        # Keep prev opening for reference
        'prev_opening_qty_std': fuzzy_find(c, 'Opening Stock Qty ( StdUnit )', 'OpeningStockQtyStdUnit'),
        'prev_opening_value':   fuzzy_find(c, 'Opening Stock Value', 'OpeningStockValue'),
        # Primary / secondary within stock period (for ref only)
        'stock_primary_qty_std': fuzzy_find(c, 'Primary Sales Qty ( StdUnit )', 'PrimarySalesQtyStdUnit'),
        'stock_primary_value':   fuzzy_find(c, 'Primary Sales Value', 'PrimarySalesValue'),
        'stock_secondary_qty_std': fuzzy_find(c, 'Total Secondary Qty ( StdUnit )',
                                               'TotalSecondaryQtyStdUnit',
                                               'Distributor Secondary Qty ( StdUnit )'),
        'stock_secondary_value': fuzzy_find(c, 'Total Secondary Value', 'TotalSecondaryValue',
                                             'Distributor Secondary Value'),
        'actual_secondary_qty_std': fuzzy_find(c, 'Actual Secondary Qty ( StdUnit )', 'ActualSecondaryQtyStdUnit'),
        'velocity':   fuzzy_find(c, 'Per Day Stock utilization (Std Unit)', 'PerDayStockutilizationStdUnit'),
        'stock_days': fuzzy_find(c, 'Stock Days', 'StockDays'),
        'opening_date': fuzzy_find(c, 'Opening Stock Date', 'OpeningStockDate'),
        'closing_date': fuzzy_find(c, 'Closing Stock Date', 'ClosingStockDate'),
        'zone':   fuzzy_find(c, 'Zone'),
        'region': fuzzy_find(c, 'Region'),
        'asm':    fuzzy_find(c, 'ASM'),
        'ase':    fuzzy_find(c, 'ASE/TSM', 'ASETSM'),
        'so':     fuzzy_find(c, 'SO/KAE', 'SOKAE'),
        'sr':     fuzzy_find(c, 'SR'),
        'employee':    fuzzy_find(c, 'Employee', 'EmployeeName'),
        'employee_id': fuzzy_find(c, 'Employee Erp Id', 'EmployeeErpId'),
        'gm':     fuzzy_find(c, 'GM/ZSM', 'GMZSM'),
        'category':    fuzzy_find(c, 'PrimaryCategory', 'Primary Category'),
        'sub_category': fuzzy_find(c, 'SecondaryCategory', 'Secondary Category'),
        'division':    fuzzy_find(c, 'ProductDivision', 'Product Division'),
        'indicative_price': fuzzy_find(c, 'Indicative Price', 'IndicativePrice'),
    }

# ============================
# UTILITIES
# ============================
def safe_float(val, default=0.0) -> float:
    try:
        if val is None or (isinstance(val, float) and np.isnan(val)):
            return default
        return float(val)
    except Exception:
        return default

def safe_str(val) -> str:
    if val is None:
        return ''
    try:
        if isinstance(val, float) and np.isnan(val):
            return ''
    except Exception:
        pass
    s = str(val).strip()
    return '' if s.lower() in ('nan', 'none', 'nat', '') else s

def to_num(series: pd.Series) -> pd.Series:
    return pd.to_numeric(series, errors='coerce').fillna(0)

def df_to_records(df: pd.DataFrame, max_rows: int = 500) -> List[Dict]:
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

def get_stock_status(doh: float) -> str:
    if doh <= 0:   return 'out_of_stock'
    if doh < 7:    return 'critical'
    if doh < 15:   return 'low'
    if doh > 60:   return 'overstock'
    if doh > 45:   return 'high'
    return 'normal'

def filter_dist_fuzzy(df: pd.DataFrame, dist_col: str, dist_name: str) -> pd.DataFrame:
    exact = df[df[dist_col].astype(str).str.strip().str.lower() == dist_name.strip().lower()]
    if len(exact) > 0:
        return exact
    return df[df[dist_col].astype(str).str.contains(
        dist_name.strip()[:8], case=False, na=False, regex=False)]

def filter_secondary_valid(df: pd.DataFrame, sku_col: Optional[str]) -> pd.DataFrame:
    """Remove no-sale-visit rows (Product is null)."""
    if sku_col and sku_col in df.columns:
        df = df[df[sku_col].notna()]
        df = df[df[sku_col].astype(str).str.strip().str.lower().isin(['nan', 'none', '']) == False]
    return df

# ============================
# SKU PRICE MAP — computed from primary file
# Value per StdUnit = Net Order Value / Qty( StdUnit )
# ============================
def build_sku_price_map(files: Dict, col_maps: Dict) -> Dict[str, float]:
    price_map: Dict[str, float] = {}
    if 'primary_sales' not in files:
        return price_map
    df = files['primary_sales']['df'].copy()
    m = col_maps['primary_sales']
    sku_col = m.get('sku_name') or m.get('sku_id')
    qty_col = m.get('qty_std')
    val_col = m.get('net_value')
    if not sku_col or not qty_col or not val_col:
        return price_map
    if not all(c in df.columns for c in [sku_col, qty_col, val_col]):
        return price_map
    df[qty_col] = to_num(df[qty_col])
    df[val_col] = to_num(df[val_col])
    grp = df.groupby(sku_col).agg(tq=(qty_col, 'sum'), tv=(val_col, 'sum')).reset_index()
    grp = grp[grp['tq'] > 0]
    grp['price'] = grp['tv'] / grp['tq']
    for _, row in grp.iterrows():
        price_map[str(row[sku_col])] = round(float(row['price']), 4)
    return price_map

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
        "files": {}, "col_maps": {}, "date_range": None, "sku_prices": {}
    }

    file_config = [
        ("primary_sales",  primary_sales,  get_primary_col_map),
        ("secondary_sales", secondary_sales, get_secondary_col_map),
        ("stock_report",   stock_report,   get_stock_col_map),
    ]

    all_dates = []
    detected_info = {}

    for file_type, upload_file, map_fn in file_config:
        if not upload_file or not upload_file.filename:
            continue
        try:
            content = await upload_file.read()
            df = read_file_smart(content, upload_file.filename)
            col_map = map_fn(df)

            # For secondary: remove no-sale visits (Product=null)
            if file_type == 'secondary_sales':
                sku_col = col_map.get('sku_name')
                df = filter_secondary_valid(df, sku_col)
                logger.info(f"Secondary after null-product filter: {len(df)} rows")

            date_col = col_map.get('date') or col_map.get('opening_date') or col_map.get('closing_date')
            if date_col and date_col in df.columns:
                dates = pd.to_datetime(df[date_col], errors='coerce').dropna()
                if len(dates):
                    all_dates.extend([dates.min(), dates.max()])

            session["files"][file_type] = {
                "df": df, "rows": len(df),
                "columns": list(df.columns),
                "filename": upload_file.filename
            }
            session["col_maps"][file_type] = col_map

            detected_info[file_type] = {
                "rows": len(df), "filename": upload_file.filename,
                "columns": list(df.columns),
                "col_map": {k: v for k, v in col_map.items() if v}
            }
        except Exception as e:
            logger.error(f"Error reading {file_type}: {e}", exc_info=True)
            raise HTTPException(status_code=400, detail=f"Error reading {file_type} ({upload_file.filename}): {str(e)}")

    if not session["files"]:
        raise HTTPException(status_code=400, detail="No valid files uploaded")

    if all_dates:
        min_d, max_d = min(all_dates), max(all_dates)
        session["date_range"] = {
            "min": min_d.strftime('%Y-%m-%d'),
            "max": max_d.strftime('%Y-%m-%d'),
            "days": (max_d - min_d).days + 1
        }

    session["sku_prices"] = build_sku_price_map(session["files"], session["col_maps"])
    sessions[session_id] = session

    return {
        "session_id": session_id,
        "files_uploaded": list(session["files"].keys()),
        "detected_info": detected_info,
        "date_range": session["date_range"]
    }

# ============================
# HELPERS: aggregate primary / secondary per distributor
# ============================
def agg_primary_per_dist(files, col_maps) -> Dict[str, Dict]:
    result = {}
    if 'primary_sales' not in files:
        return result
    df = files['primary_sales']['df'].copy()
    m = col_maps['primary_sales']
    dist_col = m.get('dist_name') or m.get('dist_id')
    qty_col = m.get('qty_std')
    val_col = m.get('net_value')
    if not dist_col or dist_col not in df.columns:
        return result
    if qty_col and qty_col in df.columns:
        df[qty_col] = to_num(df[qty_col])
    if val_col and val_col in df.columns:
        df[val_col] = to_num(df[val_col])
    agg = {}
    if qty_col and qty_col in df.columns:
        agg['primary_qty'] = (qty_col, 'sum')
    if val_col and val_col in df.columns:
        agg['primary_value'] = (val_col, 'sum')
    if not agg:
        return result
    grp = df.groupby(dist_col).agg(**agg).reset_index()
    for _, row in grp.iterrows():
        result[str(row[dist_col])] = {
            'primary_qty': round(safe_float(row.get('primary_qty', 0)), 2),
            'primary_value': round(safe_float(row.get('primary_value', 0)), 2),
        }
    return result

def agg_secondary_per_dist(files, col_maps) -> Dict[str, Dict]:
    result = {}
    if 'secondary_sales' not in files:
        return result
    df = files['secondary_sales']['df'].copy()  # already filtered
    m = col_maps['secondary_sales']
    dist_col = m.get('dist_name') or m.get('dist_id')
    qty_col = m.get('qty_std')
    val_col = m.get('net_value')
    if not dist_col or dist_col not in df.columns:
        return result
    if qty_col and qty_col in df.columns:
        df[qty_col] = to_num(df[qty_col])
    if val_col and val_col in df.columns:
        df[val_col] = to_num(df[val_col])
    agg = {}
    if qty_col and qty_col in df.columns:
        agg['secondary_qty'] = (qty_col, 'sum')
    if val_col and val_col in df.columns:
        agg['secondary_value'] = (val_col, 'sum')
    if not agg:
        return result
    grp = df.groupby(dist_col).agg(**agg).reset_index()
    for _, row in grp.iterrows():
        result[str(row[dist_col])] = {
            'secondary_qty': round(safe_float(row.get('secondary_qty', 0)), 2),
            'secondary_value': round(safe_float(row.get('secondary_value', 0)), 2),
        }
    return result

# ============================
# DISTRIBUTORS LIST
# ============================
@api_router.get("/session/{session_id}/distributors")
async def get_distributors(session_id: str):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    session = sessions[session_id]
    files = session["files"]
    col_maps = session["col_maps"]
    dist_data: Dict[str, Dict] = {}

    # ---- Step 1: Opening stock from stock_report (prev month closing) ----
    if "stock_report" in files:
        df = files["stock_report"]["df"].copy()
        m = col_maps["stock_report"]
        dist_col = m.get('dist_name') or m.get('dist_id')
        if dist_col and dist_col in df.columns:
            num_keys = ['opening_qty_std', 'opening_value', 'prev_opening_qty_std',
                        'stock_primary_qty_std', 'stock_secondary_qty_std',
                        'stock_primary_value', 'stock_secondary_value',
                        'actual_secondary_qty_std', 'velocity', 'stock_days']
            for key in num_keys:
                col = m.get(key)
                if col and col in df.columns:
                    df[col] = to_num(df[col])

            agg_spec = {}
            for key in num_keys:
                col = m.get(key)
                if col and col in df.columns:
                    agg_spec[col] = 'mean' if key in ('velocity', 'stock_days') else 'sum'
            meta_spec = df.groupby(dist_col, dropna=False).first().reset_index()

            if agg_spec:
                grp = df.groupby(dist_col, dropna=False).agg(agg_spec).reset_index()
                for _, row in grp.iterrows():
                    name = str(row[dist_col])
                    meta_row = meta_spec[meta_spec[dist_col] == row[dist_col]].iloc[0] \
                               if len(meta_spec[meta_spec[dist_col] == row[dist_col]]) > 0 \
                               else row

                    op_qty = safe_float(row.get(m.get('opening_qty_std'), 0))
                    op_val = safe_float(row.get(m.get('opening_value'), 0))
                    vel = safe_float(row.get(m.get('velocity'), 0))
                    sd = safe_float(row.get(m.get('stock_days'), 0))

                    dist_data[name] = {
                        'dist_name': name,
                        'dist_id': name,
                        'zone': safe_str(meta_row.get(m['zone'], '')) if m.get('zone') and m['zone'] in meta_spec.columns else '',
                        'region': safe_str(meta_row.get(m['region'], '')) if m.get('region') and m['region'] in meta_spec.columns else '',
                        'super_name': safe_str(meta_row.get(m['super_name'], '')) if m.get('super_name') and m['super_name'] in meta_spec.columns else '',
                        'ase': safe_str(meta_row.get(m['ase'], '')) if m.get('ase') and m['ase'] in meta_spec.columns else '',
                        'so': safe_str(meta_row.get(m['so'], '')) if m.get('so') and m['so'] in meta_spec.columns else '',
                        'asm': safe_str(meta_row.get(m['asm'], '')) if m.get('asm') and m['asm'] in meta_spec.columns else '',
                        'opening_stock': round(op_qty, 2),
                        'opening_value': round(op_val, 2),
                        # placeholders — filled by primary/secondary below
                        'primary_qty': 0, 'primary_value': 0,
                        'secondary_qty': 0, 'secondary_value': 0,
                        'current_stock': 0, 'current_value': 0,
                        'velocity': round(vel, 2),
                        'stock_days': round(min(sd, 9999), 1),
                        'stock_status': 'normal',
                    }

    # ---- Step 2: Primary per distributor ----
    pri_map = agg_primary_per_dist(files, col_maps)
    sec_map = agg_secondary_per_dist(files, col_maps)
    date_range = session.get('date_range')
    n_days = date_range['days'] if date_range else 1

    # Merge primary/secondary into dist_data; add new distributors not in stock report
    all_dist_names = set(dist_data.keys()) | set(pri_map.keys()) | set(sec_map.keys())

    for name in all_dist_names:
        if name not in dist_data:
            dist_data[name] = {
                'dist_name': name, 'dist_id': name,
                'zone': '', 'region': '', 'super_name': '', 'ase': '', 'so': '', 'asm': '',
                'opening_stock': 0, 'opening_value': 0,
                'primary_qty': 0, 'primary_value': 0,
                'secondary_qty': 0, 'secondary_value': 0,
                'current_stock': 0, 'current_value': 0,
                'velocity': 0, 'stock_days': 0, 'stock_status': 'normal',
            }
        p = pri_map.get(name, {})
        s = sec_map.get(name, {})
        dist_data[name]['primary_qty'] = p.get('primary_qty', 0)
        dist_data[name]['primary_value'] = p.get('primary_value', 0)
        dist_data[name]['secondary_qty'] = s.get('secondary_qty', 0)
        dist_data[name]['secondary_value'] = s.get('secondary_value', 0)

        # FORMULA: Current Stock = Opening Stock + Primary - Secondary
        op = dist_data[name]['opening_stock']
        pri = dist_data[name]['primary_qty']
        sec = dist_data[name]['secondary_qty']
        current = max(0.0, op + pri - sec)
        dist_data[name]['current_stock'] = round(current, 2)

        # Current Value = Opening Value + Primary Value - Secondary Value
        op_v = dist_data[name]['opening_value']
        pri_v = dist_data[name]['primary_value']
        sec_v = dist_data[name]['secondary_value']
        dist_data[name]['current_value'] = round(max(0.0, op_v + pri_v - sec_v), 2)

        # Velocity & DOH
        vel = dist_data[name].get('velocity', 0)
        if vel <= 0 and sec > 0 and n_days > 0:
            vel = sec / n_days
            dist_data[name]['velocity'] = round(vel, 2)
        if vel > 0:
            dist_data[name]['stock_days'] = round(min(current / vel, 9999), 1)
        dist_data[name]['stock_status'] = get_stock_status(dist_data[name]['stock_days'])
        dist_data[name]['primary_qty_mtd'] = dist_data[name]['primary_qty']
        dist_data[name]['primary_value_mtd'] = dist_data[name]['primary_value']

    dists = sorted(list(dist_data.values()),
                   key=lambda x: x.get('primary_qty', 0) + x.get('secondary_qty', 0), reverse=True)
    total = len(dists)
    summary = {
        'total_distributors': total,
        'total_primary_qty': round(sum(d.get('primary_qty', 0) for d in dists), 2),
        'total_primary_value': round(sum(d.get('primary_value', 0) for d in dists), 2),
        'total_secondary_qty': round(sum(d.get('secondary_qty', 0) for d in dists), 2),
        'total_secondary_value': round(sum(d.get('secondary_value', 0) for d in dists), 2),
        'total_opening_stock': round(sum(d.get('opening_stock', 0) for d in dists), 2),
        'total_current_stock': round(sum(d.get('current_stock', 0) for d in dists), 2),
        'avg_doh': round(sum(d.get('stock_days', 0) for d in dists) / max(total, 1), 1),
        'critical_count': sum(1 for d in dists if d.get('stock_status') in ['critical', 'out_of_stock']),
        'overstock_count': sum(1 for d in dists if d.get('stock_status') in ['overstock', 'high']),
        'healthy_count': sum(1 for d in dists if d.get('stock_status') == 'normal'),
    }
    return {"distributors": dists, "summary": summary,
            "date_range": session.get("date_range"), "files_uploaded": list(files.keys())}

# ============================
# DISTRIBUTOR DETAIL HELPER
# ============================
async def _get_distributor_detail(session_id: str, dist_name: str):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")
    dist_name = unquote(dist_name)
    session = sessions[session_id]
    files = session["files"]
    col_maps = session["col_maps"]
    date_range = session.get('date_range')
    n_days = date_range['days'] if date_range else 1

    result = {"dist_name": dist_name, "info": {}, "kpis": {}, "daily_trend": [], "stock_flow": {}, "category_breakdown": []}

    opening_qty, opening_val = 0.0, 0.0

    # Opening from stock report (closing of prev month)
    if "stock_report" in files:
        df = files["stock_report"]["df"].copy()
        m = col_maps["stock_report"]
        dist_col = m.get('dist_name') or m.get('dist_id')
        if dist_col and dist_col in df.columns:
            dist_df = filter_dist_fuzzy(df, dist_col, dist_name)
            if len(dist_df) > 0:
                for key in ['opening_qty_std', 'opening_value', 'velocity', 'stock_days']:
                    col = m.get(key)
                    if col and col in dist_df.columns:
                        dist_df = dist_df.copy()
                        dist_df[col] = to_num(dist_df[col])

                opening_qty = float(to_num(dist_df.get(m.get('opening_qty_std'), pd.Series([0]))).sum())
                opening_val = float(to_num(dist_df.get(m.get('opening_value'), pd.Series([0]))).sum())
                vel = float(to_num(dist_df.get(m.get('velocity'), pd.Series([0]))).mean())
                sd  = float(to_num(dist_df.get(m.get('stock_days'), pd.Series([0]))).mean())

                first = dist_df.iloc[0]
                for key, label in [('zone','zone'),('region','region'),('super_name','super_stockist'),
                                    ('ase','ase'),('so','so'),('asm','asm'),('gm','gm')]:
                    col = m.get(key)
                    if col and col in dist_df.columns:
                        result["info"][label] = safe_str(first.get(col, ''))

                sku_col = m.get('sku_id') or m.get('sku_name')
                if sku_col and sku_col in dist_df.columns:
                    result["kpis"]["total_skus_stock"] = int(dist_df[sku_col].nunique())

                result["kpis"]["ref_velocity"] = round(vel, 2)
                result["kpis"]["ref_stock_days"] = round(min(sd, 9999), 1)

    # Primary for this distributor
    primary_qty, primary_val = 0.0, 0.0
    if "primary_sales" in files:
        df = files["primary_sales"]["df"].copy()
        m = col_maps["primary_sales"]
        dist_col = m.get('dist_name') or m.get('dist_id')
        if dist_col and dist_col in df.columns:
            p_df = filter_dist_fuzzy(df, dist_col, dist_name)
            if len(p_df) > 0:
                qty_col = m.get('qty_std')
                val_col = m.get('net_value')
                date_col = m.get('date')
                cat_col = m.get('category')
                if qty_col and qty_col in p_df.columns:
                    p_df = p_df.copy()
                    p_df[qty_col] = to_num(p_df[qty_col])
                    primary_qty = float(p_df[qty_col].sum())
                if val_col and val_col in p_df.columns:
                    p_df[val_col] = to_num(p_df[val_col])
                    primary_val = float(p_df[val_col].sum())
                if date_col and date_col in p_df.columns and qty_col and qty_col in p_df.columns:
                    p_df[date_col] = pd.to_datetime(p_df[date_col], errors='coerce')
                    p_df = p_df.dropna(subset=[date_col])
                    if len(p_df) > 0:
                        daily = p_df.groupby(p_df[date_col].dt.date)[qty_col].sum().reset_index()
                        daily_val = {}
                        if val_col in p_df.columns:
                            dv = p_df.groupby(p_df[date_col].dt.date)[val_col].sum()
                            daily_val = dv.to_dict()
                        result["daily_trend"] = [
                            {"date": str(r.iloc[0]), "primary_qty": round(float(r.iloc[1]), 2),
                             "primary_value": round(float(daily_val.get(r.iloc[0], 0)), 2),
                             "secondary_qty": 0, "secondary_value": 0}
                            for _, r in daily.iterrows()
                        ]
                # Category breakdown
                if cat_col and cat_col in p_df.columns and qty_col and qty_col in p_df.columns:
                    cat_df = p_df.groupby(cat_col)[qty_col].sum().reset_index()
                    cat_df.columns = ['name', 'value']
                    cat_df = cat_df[cat_df['value'] > 0].sort_values('value', ascending=False).head(12)
                    result["category_breakdown"] = df_to_records(cat_df)

    # Secondary for this distributor
    secondary_qty, secondary_val = 0.0, 0.0
    if "secondary_sales" in files:
        df = files["secondary_sales"]["df"].copy()  # already filtered
        m = col_maps["secondary_sales"]
        dist_col = m.get('dist_name') or m.get('dist_id')
        if dist_col and dist_col in df.columns:
            s_df = filter_dist_fuzzy(df, dist_col, dist_name)
            if len(s_df) > 0:
                qty_col = m.get('qty_std')
                val_col = m.get('net_value')
                date_col = m.get('date')
                if qty_col and qty_col in s_df.columns:
                    s_df = s_df.copy()
                    s_df[qty_col] = to_num(s_df[qty_col])
                    secondary_qty = float(s_df[qty_col].sum())
                if val_col and val_col in s_df.columns:
                    s_df[val_col] = to_num(s_df[val_col])
                    secondary_val = float(s_df[val_col].sum())
                if date_col and date_col in s_df.columns and qty_col and qty_col in s_df.columns:
                    s_df[date_col] = pd.to_datetime(s_df[date_col], errors='coerce')
                    s_df = s_df.dropna(subset=[date_col])
                    if len(s_df) > 0:
                        daily_sec = s_df.groupby(s_df[date_col].dt.date)[qty_col].sum().to_dict()
                        daily_sec_val = {}
                        if val_col and val_col in s_df.columns:
                            daily_sec_val = s_df.groupby(s_df[date_col].dt.date)[val_col].sum().to_dict()
                        existing = {r['date'] for r in result["daily_trend"]}
                        for d, v in daily_sec.items():
                            ds = str(d)
                            sv = float(daily_sec_val.get(d, 0))
                            if ds in existing:
                                for r in result["daily_trend"]:
                                    if r['date'] == ds:
                                        r['secondary_qty'] = round(float(v), 2)
                                        r['secondary_value'] = round(sv, 2)
                            else:
                                result["daily_trend"].append({
                                    "date": ds, "primary_qty": 0, "primary_value": 0,
                                    "secondary_qty": round(float(v), 2), "secondary_value": round(sv, 2)
                                })
                        result["daily_trend"].sort(key=lambda x: x['date'])

    # FORMULA: Current Stock = Opening Stock + Primary - Secondary
    current_stock = max(0.0, opening_qty + primary_qty - secondary_qty)
    current_value = max(0.0, opening_val + primary_val - secondary_val)

    result["kpis"].update({
        "opening_stock": round(opening_qty, 2),
        "opening_value": round(opening_val, 2),
        "primary_qty": round(primary_qty, 2),
        "primary_value": round(primary_val, 2),
        "secondary_qty": round(secondary_qty, 2),
        "secondary_value": round(secondary_val, 2),
        "current_stock": round(current_stock, 2),
        "current_value": round(current_value, 2),
    })

    # Velocity & DOH based on secondary data
    vel = result["kpis"].get("ref_velocity", 0)
    if vel <= 0 and secondary_qty > 0 and n_days > 0:
        vel = secondary_qty / n_days
    result["kpis"]["velocity"] = round(vel, 2)
    doh = (current_stock / vel) if vel > 0 else 0
    result["kpis"]["stock_days"] = round(min(doh, 9999), 1)
    result["kpis"]["stock_status"] = get_stock_status(result["kpis"]["stock_days"])

    # Stock flow for funnel chart
    result["stock_flow"] = {
        "opening": round(opening_qty, 2),
        "opening_value": round(opening_val, 2),
        "primary_in": round(primary_qty, 2),
        "primary_value": round(primary_val, 2),
        "secondary_out": round(secondary_qty, 2),
        "secondary_value": round(secondary_val, 2),
        "current": round(current_stock, 2),
        "current_value": round(current_value, 2),
    }
    return result

# NOTE: detail route registered AFTER sub-routes to avoid wildcard path capturing /skus, /timeline etc.
# ============================
# SKU TABLE
# ============================
@api_router.get("/session/{session_id}/distributor/{dist_name:path}/skus")
async def get_distributor_skus(session_id: str, dist_name: str):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")
    dist_name = unquote(dist_name)
    session = sessions[session_id]
    files = session["files"]
    col_maps = session["col_maps"]
    sku_prices = session.get("sku_prices", {})
    skus: Dict[str, Dict] = {}

    # Primary per SKU for this distributor
    if "primary_sales" in files:
        df = files["primary_sales"]["df"].copy()
        m = col_maps["primary_sales"]
        dist_col = m.get('dist_name') or m.get('dist_id')
        sku_name_col = m.get('sku_name')
        sku_id_col = m.get('sku_id')
        qty_col = m.get('qty_std')
        val_col = m.get('net_value')
        cat_col = m.get('category')
        sub_cat_col = m.get('sub_category')
        div_col = m.get('division')

        if dist_col and dist_col in df.columns:
            p_df = filter_dist_fuzzy(df, dist_col, dist_name)
            if len(p_df) > 0:
                if qty_col and qty_col in p_df.columns:
                    p_df = p_df.copy()
                    p_df[qty_col] = to_num(p_df[qty_col])
                if val_col and val_col in p_df.columns:
                    p_df[val_col] = to_num(p_df[val_col])
                sku_col = sku_name_col if sku_name_col and sku_name_col in p_df.columns else sku_id_col
                if sku_col and sku_col in p_df.columns:
                    for _, row in p_df.iterrows():
                        sk_nm = safe_str(row.get(sku_col, ''))
                        sk_id = safe_str(row.get(sku_id_col, sk_nm)) if sku_id_col and sku_id_col in p_df.columns else sk_nm
                        if not sk_nm:
                            continue
                        key = sk_nm
                        if key not in skus:
                            skus[key] = {
                                'sku_id': sk_id, 'sku_name': sk_nm,
                                'category': safe_str(row.get(cat_col, '')) if cat_col and cat_col in p_df.columns else '',
                                'sub_category': safe_str(row.get(sub_cat_col, '')) if sub_cat_col and sub_cat_col in p_df.columns else '',
                                'division': safe_str(row.get(div_col, '')) if div_col and div_col in p_df.columns else '',
                                'opening_stock': 0, 'primary_qty': 0, 'primary_value': 0,
                                'secondary_qty': 0, 'secondary_value': 0,
                                'current_stock': 0, 'current_value': 0,
                                'velocity': 0, 'stock_days': 0, 'stock_status': 'normal',
                                'price_per_unit': 0,
                            }
                        pq = safe_float(row.get(qty_col, 0)) if qty_col and qty_col in p_df.columns else 0
                        pv = safe_float(row.get(val_col, 0)) if val_col and val_col in p_df.columns else 0
                        skus[key]['primary_qty'] = round(skus[key]['primary_qty'] + pq, 4)
                        skus[key]['primary_value'] = round(skus[key]['primary_value'] + pv, 4)

    # Secondary per SKU
    if "secondary_sales" in files:
        df = files["secondary_sales"]["df"].copy()
        m = col_maps["secondary_sales"]
        dist_col = m.get('dist_name') or m.get('dist_id')
        sku_name_col = m.get('sku_name')
        qty_col = m.get('qty_std')
        val_col = m.get('net_value')

        if dist_col and dist_col in df.columns:
            s_df = filter_dist_fuzzy(df, dist_col, dist_name)
            if len(s_df) > 0 and sku_name_col and sku_name_col in s_df.columns:
                if qty_col and qty_col in s_df.columns:
                    s_df = s_df.copy()
                    s_df[qty_col] = to_num(s_df[qty_col])
                if val_col and val_col in s_df.columns:
                    s_df[val_col] = to_num(s_df[val_col])
                for _, row in s_df.iterrows():
                    sk_nm = safe_str(row.get(sku_name_col, ''))
                    if not sk_nm:
                        continue
                    if sk_nm not in skus:
                        skus[sk_nm] = {
                            'sku_id': sk_nm, 'sku_name': sk_nm,
                            'category': '', 'sub_category': '', 'division': '',
                            'opening_stock': 0, 'primary_qty': 0, 'primary_value': 0,
                            'secondary_qty': 0, 'secondary_value': 0,
                            'current_stock': 0, 'current_value': 0,
                            'velocity': 0, 'stock_days': 0, 'stock_status': 'normal',
                            'price_per_unit': 0,
                        }
                    sq = safe_float(row.get(qty_col, 0)) if qty_col else 0
                    sv = safe_float(row.get(val_col, 0)) if val_col else 0
                    skus[sk_nm]['secondary_qty'] = round(skus[sk_nm]['secondary_qty'] + sq, 4)
                    skus[sk_nm]['secondary_value'] = round(skus[sk_nm]['secondary_value'] + sv, 4)

    # ── STEP 3: Opening stock per SKU from stock_report (previous month's closing = current opening) ──
    if "stock_report" in files:
        df_st = files["stock_report"]["df"].copy()
        m_st = col_maps["stock_report"]
        dist_col_st = m_st.get('dist_name') or m_st.get('dist_id')
        sku_col_st  = m_st.get('sku_name') or m_st.get('sku_id')
        qty_col_st  = m_st.get('opening_qty_std')   # Closing of prev month = this month's opening
        val_col_st  = m_st.get('opening_value')
        ind_price_st = m_st.get('indicative_price')
        vel_col_st  = m_st.get('velocity')
        cat_col_st  = m_st.get('category')

        if dist_col_st and dist_col_st in df_st.columns and sku_col_st and sku_col_st in df_st.columns:
            st_df = filter_dist_fuzzy(df_st, dist_col_st, dist_name)
            if len(st_df) > 0:
                for col in [qty_col_st, val_col_st, ind_price_st, vel_col_st]:
                    if col and col in st_df.columns:
                        st_df[col] = to_num(st_df[col])
                for _, row in st_df.iterrows():
                    sk_nm = safe_str(row.get(sku_col_st, ''))
                    if not sk_nm:
                        continue
                    if sk_nm not in skus:
                        skus[sk_nm] = {
                            'sku_id': sk_nm, 'sku_name': sk_nm,
                            'category': safe_str(row.get(cat_col_st, '')) if cat_col_st and cat_col_st in st_df.columns else '',
                            'sub_category': '', 'division': '',
                            'opening_stock': 0, 'opening_value': 0,
                            'primary_qty': 0, 'primary_value': 0,
                            'secondary_qty': 0, 'secondary_value': 0,
                            'current_stock': 0, 'current_value': 0,
                            'velocity': 0, 'stock_days': 0, 'stock_status': 'normal',
                            'price_per_unit': 0,
                        }
                    op_qty = safe_float(row.get(qty_col_st, 0)) if qty_col_st and qty_col_st in st_df.columns else 0
                    op_val = safe_float(row.get(val_col_st, 0)) if val_col_st and val_col_st in st_df.columns else 0
                    ind_p  = safe_float(row.get(ind_price_st, 0)) if ind_price_st and ind_price_st in st_df.columns else 0
                    vel_st = safe_float(row.get(vel_col_st, 0)) if vel_col_st and vel_col_st in st_df.columns else 0
                    skus[sk_nm]['opening_stock'] = round(op_qty, 2)
                    skus[sk_nm]['opening_value'] = round(op_val, 2)
                    if ind_p > 0:
                        skus[sk_nm]['_indicative_price'] = round(ind_p, 2)
                    if vel_st > 0:
                        skus[sk_nm]['_stock_velocity'] = round(vel_st, 4)
                    if not skus[sk_nm].get('category') and cat_col_st and cat_col_st in st_df.columns:
                        skus[sk_nm]['category'] = safe_str(row.get(cat_col_st, ''))

    # ── STEP 4: Compute current stock, price, velocity, DOH per SKU ──
    session_date_range = session.get('date_range')
    n_days = max(session_date_range['days'] if session_date_range else 1, 1)
    for key, sku in skus.items():
        # Price hierarchy: primary price map → indicative price from stock → derived from primary
        price = sku_prices.get(sku['sku_name'], sku_prices.get(sku.get('sku_id', ''), 0))
        if price == 0:
            price = sku.pop('_indicative_price', 0)
        if price == 0 and sku['primary_qty'] > 0:
            price = sku['primary_value'] / sku['primary_qty']
        else:
            sku.pop('_indicative_price', None)
        sku['price_per_unit'] = round(price, 2)

        # FORMULA: Current Stock = Opening Stock + Primary (MTD) − Secondary (MTD)
        op  = sku['opening_stock']
        pri = sku['primary_qty']
        sec = sku['secondary_qty']
        current = max(0.0, op + pri - sec)
        sku['current_stock'] = round(current, 2)
        sku['current_value'] = round(current * price, 2)
        sku['primary_qty']   = round(pri, 2)
        sku['primary_value'] = round(sku['primary_value'], 2)
        sku['secondary_qty'] = round(sec, 2)
        sku['secondary_value'] = round(sku['secondary_value'], 2)

        # Velocity: prefer stock-file velocity, else compute from secondary/days
        vel = sku.pop('_stock_velocity', 0)
        if vel <= 0 and sec > 0:
            vel = sec / n_days
        sku['velocity']   = round(vel, 3)
        sku['stock_days'] = round(min(current / vel, 9999) if vel > 0 else 0, 1)
        sku['stock_status'] = get_stock_status(sku['stock_days'])

    sku_list = sorted(list(skus.values()),
                      key=lambda x: x.get('primary_qty', 0) + x.get('secondary_qty', 0),
                      reverse=True)
    return {"skus": sku_list, "total_skus": len(sku_list)}

# ============================
# SKU DAILY BREAKDOWN
# ============================
@api_router.get("/session/{session_id}/distributor/{dist_name:path}/sku-daily")
async def get_sku_daily(session_id: str, dist_name: str):
    """Per-SKU daily primary/secondary with running balance."""
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")
    dist_name = unquote(dist_name)
    session = sessions[session_id]
    files = session["files"]
    col_maps = session["col_maps"]
    sku_data: Dict[str, Dict] = {}

    def ensure_sku(nm, sid=''):
        if nm not in sku_data:
            sku_data[nm] = {'sku_name': nm, 'sku_id': sid or nm,
                            'primary_by_date': {}, 'secondary_by_date': {}}

    if "primary_sales" in files:
        df = files["primary_sales"]["df"].copy()
        m = col_maps["primary_sales"]
        dist_col = m.get('dist_name') or m.get('dist_id')
        sku_col = m.get('sku_name') or m.get('sku_id')
        qty_col = m.get('qty_std')
        val_col = m.get('net_value')
        date_col = m.get('date')
        if dist_col and dist_col in df.columns and sku_col and sku_col in df.columns:
            p_df = filter_dist_fuzzy(df, dist_col, dist_name)
            if len(p_df) > 0 and date_col and date_col in p_df.columns:
                p_df = p_df.copy()
                p_df[date_col] = pd.to_datetime(p_df[date_col], errors='coerce')
                if qty_col and qty_col in p_df.columns:
                    p_df[qty_col] = to_num(p_df[qty_col])
                if val_col and val_col in p_df.columns:
                    p_df[val_col] = to_num(p_df[val_col])
                for _, row in p_df.dropna(subset=[date_col]).iterrows():
                    sk = safe_str(row.get(sku_col, ''))
                    if not sk: continue
                    ensure_sku(sk)
                    d = str(row[date_col].date())
                    if d not in sku_data[sk]['primary_by_date']:
                        sku_data[sk]['primary_by_date'][d] = {'qty': 0, 'value': 0}
                    sku_data[sk]['primary_by_date'][d]['qty'] += safe_float(row.get(qty_col, 0))
                    sku_data[sk]['primary_by_date'][d]['value'] += safe_float(row.get(val_col, 0))

    if "secondary_sales" in files:
        df = files["secondary_sales"]["df"].copy()
        m = col_maps["secondary_sales"]
        dist_col = m.get('dist_name') or m.get('dist_id')
        sku_col = m.get('sku_name') or m.get('sku_id')
        qty_col = m.get('qty_std')
        val_col = m.get('net_value')
        date_col = m.get('date')
        if dist_col and dist_col in df.columns and sku_col and sku_col in df.columns:
            s_df = filter_dist_fuzzy(df, dist_col, dist_name)
            if len(s_df) > 0 and date_col and date_col in s_df.columns:
                s_df = s_df.copy()
                s_df[date_col] = pd.to_datetime(s_df[date_col], errors='coerce')
                if qty_col and qty_col in s_df.columns:
                    s_df[qty_col] = to_num(s_df[qty_col])
                if val_col and val_col in s_df.columns:
                    s_df[val_col] = to_num(s_df[val_col])
                for _, row in s_df.dropna(subset=[date_col]).iterrows():
                    sk = safe_str(row.get(sku_col, ''))
                    if not sk: continue
                    ensure_sku(sk)
                    d = str(row[date_col].date())
                    if d not in sku_data[sk]['secondary_by_date']:
                        sku_data[sk]['secondary_by_date'][d] = {'qty': 0, 'value': 0}
                    sku_data[sk]['secondary_by_date'][d]['qty'] += safe_float(row.get(qty_col, 0))
                    sku_data[sk]['secondary_by_date'][d]['value'] += safe_float(row.get(val_col, 0))

    # ── Load opening stock per SKU from stock_report ──
    sku_opening: Dict[str, float] = {}
    if "stock_report" in files:
        df_st = files["stock_report"]["df"].copy()
        m_st  = col_maps["stock_report"]
        dist_col_st = m_st.get('dist_name') or m_st.get('dist_id')
        sku_col_st  = m_st.get('sku_name') or m_st.get('sku_id')
        qty_col_st  = m_st.get('opening_qty_std')  # prev month closing = current opening
        if dist_col_st and dist_col_st in df_st.columns and sku_col_st and sku_col_st in df_st.columns and qty_col_st and qty_col_st in df_st.columns:
            st_df = filter_dist_fuzzy(df_st, dist_col_st, dist_name)
            if len(st_df) > 0:
                st_df[qty_col_st] = to_num(st_df[qty_col_st])
                for _, row in st_df.iterrows():
                    sk_nm = safe_str(row.get(sku_col_st, ''))
                    if sk_nm:
                        sku_opening[sk_nm] = round(safe_float(row.get(qty_col_st, 0)), 2)

    output = {}
    for sk_nm, data in sku_data.items():
        all_dates = sorted(set(list(data['primary_by_date'].keys()) + list(data['secondary_by_date'].keys())))
        opening   = sku_opening.get(sk_nm, 0.0)   # ← start from real opening stock
        balance   = opening
        daily = []
        for d in all_dates:
            pq = data['primary_by_date'].get(d, {}).get('qty', 0)
            pv = data['primary_by_date'].get(d, {}).get('value', 0)
            sq = data['secondary_by_date'].get(d, {}).get('qty', 0)
            sv = data['secondary_by_date'].get(d, {}).get('value', 0)
            balance = max(0.0, balance + pq - sq)
            daily.append({
                'date': d,
                'primary_qty':   round(pq, 2), 'primary_value':   round(pv, 2),
                'secondary_qty': round(sq, 2), 'secondary_value': round(sv, 2),
                'current_stock': round(balance, 2),   # renamed: running_balance → current_stock
            })
        output[sk_nm] = {
            'sku_name':       sk_nm,
            'opening_stock':  round(opening, 2),
            'total_primary':  round(sum(d['primary_qty']   for d in daily), 2),
            'total_secondary':round(sum(d['secondary_qty'] for d in daily), 2),
            'current_balance':round(balance, 2),
            'daily': daily
        }
    return {"skus": output, "total_skus": len(output)}

# ============================
# ORDER TIMELINE — vertical bi-directional flowchart format
# ============================
@api_router.get("/session/{session_id}/distributor/{dist_name:path}/timeline")
async def get_order_timeline(session_id: str, dist_name: str):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")
    dist_name = unquote(dist_name)
    session = sessions[session_id]
    files = session["files"]
    col_maps = session["col_maps"]

    day_map: Dict[str, Dict] = {}

    # Primary side
    if "primary_sales" in files:
        df = files["primary_sales"]["df"].copy()
        m = col_maps["primary_sales"]
        dist_col = m.get('dist_name') or m.get('dist_id')
        if dist_col and dist_col in df.columns:
            p_df = filter_dist_fuzzy(df, dist_col, dist_name)
            if len(p_df) > 0:
                date_col = m.get('date')
                sku_col = m.get('sku_name') or m.get('sku_id')
                qty_col = m.get('qty_std')
                val_col = m.get('net_value')
                order_col = m.get('order_id')
                if date_col and date_col in p_df.columns:
                    p_df = p_df.copy()
                    p_df[date_col] = pd.to_datetime(p_df[date_col], errors='coerce')
                    if qty_col and qty_col in p_df.columns:
                        p_df[qty_col] = to_num(p_df[qty_col])
                    if val_col and val_col in p_df.columns:
                        p_df[val_col] = to_num(p_df[val_col])
                    for d, grp in p_df.dropna(subset=[date_col]).groupby(p_df[date_col].dt.date):
                        ds = str(d)
                        if ds not in day_map:
                            day_map[ds] = {'date': ds, 'primary': None, 'secondary': None}
                        skus_list = []
                        if sku_col and sku_col in grp.columns:
                            for sk, sg in grp.groupby(sku_col):
                                skus_list.append({
                                    'sku': safe_str(sk),
                                    'qty': round(float(to_num(sg[qty_col]).sum()) if qty_col and qty_col in sg.columns else 0, 2),
                                    'value': round(float(to_num(sg[val_col]).sum()) if val_col and val_col in sg.columns else 0, 2),
                                })
                        orders = []
                        if order_col and order_col in grp.columns:
                            for oid, og in grp.groupby(order_col):
                                orders.append({'order_id': str(oid),
                                               'qty': round(float(to_num(og[qty_col]).sum()) if qty_col and qty_col in og.columns else 0, 2),
                                               'value': round(float(to_num(og[val_col]).sum()) if val_col and val_col in og.columns else 0, 2)})
                        day_map[ds]['primary'] = {
                            'total_qty': round(float(to_num(grp[qty_col]).sum()) if qty_col and qty_col in grp.columns else 0, 2),
                            'total_value': round(float(to_num(grp[val_col]).sum()) if val_col and val_col in grp.columns else 0, 2),
                            'skus': skus_list[:20],
                            'orders': orders[:20],
                        }

    # Secondary side
    if "secondary_sales" in files:
        df = files["secondary_sales"]["df"].copy()
        m = col_maps["secondary_sales"]
        dist_col = m.get('dist_name') or m.get('dist_id')
        if dist_col and dist_col in df.columns:
            s_df = filter_dist_fuzzy(df, dist_col, dist_name)
            if len(s_df) > 0:
                date_col = m.get('date')
                sku_col = m.get('sku_name') or m.get('sku_id')
                qty_col = m.get('qty_std')
                val_col = m.get('net_value')
                if date_col and date_col in s_df.columns:
                    s_df = s_df.copy()
                    s_df[date_col] = pd.to_datetime(s_df[date_col], errors='coerce')
                    if qty_col and qty_col in s_df.columns:
                        s_df[qty_col] = to_num(s_df[qty_col])
                    if val_col and val_col in s_df.columns:
                        s_df[val_col] = to_num(s_df[val_col])
                    for d, grp in s_df.dropna(subset=[date_col]).groupby(s_df[date_col].dt.date):
                        ds = str(d)
                        if ds not in day_map:
                            day_map[ds] = {'date': ds, 'primary': None, 'secondary': None}
                        skus_list = []
                        if sku_col and sku_col in grp.columns:
                            for sk, sg in grp.groupby(sku_col):
                                skus_list.append({
                                    'sku': safe_str(sk),
                                    'qty': round(float(to_num(sg[qty_col]).sum()) if qty_col and qty_col in sg.columns else 0, 2),
                                    'value': round(float(to_num(sg[val_col]).sum()) if val_col and val_col in sg.columns else 0, 2),
                                })
                        day_map[ds]['secondary'] = {
                            'total_qty': round(float(to_num(grp[qty_col]).sum()) if qty_col and qty_col in grp.columns else 0, 2),
                            'total_value': round(float(to_num(grp[val_col]).sum()) if val_col and val_col in grp.columns else 0, 2),
                            'skus': skus_list[:20],
                        }

    days = sorted(day_map.values(), key=lambda x: x['date'])
    total_primary_qty = sum((d['primary']['total_qty'] if d['primary'] else 0) for d in days)
    total_secondary_qty = sum((d['secondary']['total_qty'] if d['secondary'] else 0) for d in days)
    total_primary_val = sum((d['primary']['total_value'] if d['primary'] else 0) for d in days)
    total_secondary_val = sum((d['secondary']['total_value'] if d['secondary'] else 0) for d in days)

    return {
        "days": days,
        "total_days": len(days),
        "total_primary_qty": round(total_primary_qty, 2),
        "total_secondary_qty": round(total_secondary_qty, 2),
        "total_primary_value": round(total_primary_val, 2),
        "total_secondary_value": round(total_secondary_val, 2),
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
    date_range = session.get('date_range')
    n_days = date_range['days'] if date_range else 1

    metrics = {
        'stock_days': 0, 'velocity': 0,
        'primary_qty': 0, 'primary_value': 0,
        'secondary_qty': 0, 'secondary_value': 0,
        'opening_stock': 0, 'current_stock': 0,
        'total_skus': 0, 'zero_sec_skus': 0,
        'n_days': n_days,
    }

    if "stock_report" in files:
        df = files["stock_report"]["df"].copy()
        m = col_maps["stock_report"]
        dist_col = m.get('dist_name') or m.get('dist_id')
        if dist_col and dist_col in df.columns:
            dist_df = filter_dist_fuzzy(df, dist_col, dist_name)
            if len(dist_df) > 0:
                vel_col = m.get('velocity')
                sd_col = m.get('stock_days')
                op_col = m.get('opening_qty_std')
                if vel_col and vel_col in dist_df.columns:
                    metrics['velocity'] = float(to_num(dist_df[vel_col]).mean())
                if sd_col and sd_col in dist_df.columns:
                    metrics['stock_days'] = float(to_num(dist_df[sd_col]).mean())
                if op_col and op_col in dist_df.columns:
                    metrics['opening_stock'] = float(to_num(dist_df[op_col]).sum())
                sku_col = m.get('sku_id') or m.get('sku_name')
                sec_col = m.get('stock_secondary_qty_std') or m.get('actual_secondary_qty_std')
                if sku_col and sku_col in dist_df.columns:
                    metrics['total_skus'] = int(dist_df[sku_col].nunique())
                if sec_col and sec_col in dist_df.columns:
                    metrics['zero_sec_skus'] = int((to_num(dist_df[sec_col]) == 0).sum())

    # Get primary & secondary totals for this dist
    pri_map = agg_primary_per_dist(files, col_maps)
    sec_map = agg_secondary_per_dist(files, col_maps)
    p = pri_map.get(dist_name, {})
    s = sec_map.get(dist_name, {})
    metrics['primary_qty'] = p.get('primary_qty', 0)
    metrics['primary_value'] = p.get('primary_value', 0)
    metrics['secondary_qty'] = s.get('secondary_qty', 0)
    metrics['secondary_value'] = s.get('secondary_value', 0)
    metrics['current_stock'] = max(0, metrics['opening_stock'] + metrics['primary_qty'] - metrics['secondary_qty'])

    if metrics['velocity'] <= 0 and metrics['secondary_qty'] > 0 and n_days > 0:
        metrics['velocity'] = metrics['secondary_qty'] / n_days
    if metrics['velocity'] > 0 and metrics['current_stock'] > 0:
        metrics['stock_days'] = min(metrics['current_stock'] / metrics['velocity'], 9999)

    # ---- SCORING ENGINE ----
    recs, insights = [], []
    score = 70

    pri = metrics['primary_qty']
    sec = metrics['secondary_qty']
    sd  = metrics['stock_days']
    vel = metrics['velocity']
    op  = metrics['opening_stock']
    cur = metrics['current_stock']

    # 1. Stock health
    if sd <= 0:
        recs.append({"type": "stock", "priority": "critical",
                     "message": "STOCKOUT ALERT: No stock on hand. Immediate replenishment required.",
                     "action": "Place emergency purchase order today. Verify if stock data is current."})
        score -= 35
    elif sd < 7:
        recs.append({"type": "stock", "priority": "critical",
                     "message": f"Critical: Only {sd:.0f} days of stock remaining. Stockout imminent.",
                     "action": "Initiate emergency replenishment. Escalate to ASM immediately."})
        score -= 25
    elif sd < 15:
        recs.append({"type": "stock", "priority": "high",
                     "message": f"Low stock: {sd:.0f} days remaining. Order within 3-4 days.",
                     "action": "Raise primary order this week. Monitor daily outflow."})
        score -= 12
    elif sd > 75:
        recs.append({"type": "stock", "priority": "medium",
                     "message": f"Severe overstock: {sd:.0f} days on hand. Capital is tied up.",
                     "action": "Drive secondary aggressively. Explore redistribution or return to company."})
        score -= 18
    elif sd > 45:
        recs.append({"type": "stock", "priority": "medium",
                     "message": f"Overstock: {sd:.0f} days on hand. Push secondary sales urgently.",
                     "action": "Increase beat coverage and retailer engagement to reduce inventory."})
        score -= 8
    else:
        recs.append({"type": "stock", "priority": "positive",
                     "message": f"Healthy stock level: {sd:.0f} days on hand. Optimal range.",
                     "action": "Maintain replenishment cadence. Review SKU-level for outliers."})
        score += 8

    # 2. Primary-Secondary sell-through alignment
    if pri > 0 and sec > 0:
        ratio = sec / pri
        if ratio < 0.35:
            recs.append({"type": "sales", "priority": "critical",
                         "message": f"Severe loading gap: secondary is only {ratio*100:.0f}% of primary. Stock piling at distributor.",
                         "action": "Immediate secondary push. Review beat performance, outlet activation, and market execution."})
            score -= 22
        elif ratio < 0.60:
            recs.append({"type": "sales", "priority": "high",
                         "message": f"Secondary gap: {ratio*100:.0f}% sell-through vs primary. Distributor holding excess.",
                         "action": "Focus on top SKUs with highest stock. Deploy field team for outlet-level push."})
            score -= 14
        elif ratio < 0.85:
            recs.append({"type": "sales", "priority": "medium",
                         "message": f"Moderate gap: secondary at {ratio*100:.0f}% of primary. Improvement needed.",
                         "action": "Review beat productivity. Identify slow-moving SKUs."})
            score -= 6
        elif ratio > 1.15:
            recs.append({"type": "sales", "priority": "positive",
                         "message": f"Exceptional market pull: secondary {ratio*100:.0f}% of primary loading. Strong demand.",
                         "action": "Increase primary loading to capitalize on demand. Ensure no stockout risk."})
            score += 12
        else:
            recs.append({"type": "sales", "priority": "positive",
                         "message": f"Good sell-through alignment: {ratio*100:.0f}%. Market is absorbing primary efficiently.",
                         "action": "Maintain current coverage. Look for expansion opportunities."})
            score += 6
    elif pri > 0 and sec == 0:
        recs.append({"type": "sales", "priority": "critical",
                     "message": "Zero secondary recorded. Either data not captured or market completely inactive.",
                     "action": "Verify secondary data upload. Confirm field team activity. Check if distributor is active."})
        score -= 20
    elif sec > 0 and pri == 0:
        recs.append({"type": "sales", "priority": "medium",
                     "message": "Secondary sales present but no primary loading in current period.",
                     "action": "Check if primary order report is uploaded. Distributor may be selling from old stock."})
        score -= 5

    # 3. Velocity insights
    if vel > 0 and n_days >= 3:
        daily_run_rate = vel
        insights.append(f"Secondary run rate: {daily_run_rate:.1f} std units/day over {n_days} days. Monthly projection: {daily_run_rate*30:.0f} units.")
    elif vel > 0:
        insights.append(f"Velocity: {vel:.2f} std units/day (limited data — only {n_days} day(s) of secondary data).")

    # 4. Stock depletion rate
    if op > 0 and cur < op:
        dep_pct = ((op - cur) / op) * 100
        insights.append(f"Stock depleted by {dep_pct:.0f}% from opening — {cur:.0f} units remain from {op:.0f} opening stock.")
    elif op > 0 and cur > op:
        build_pct = ((cur - op) / op) * 100
        insights.append(f"Net stock build-up: +{build_pct:.0f}% over opening. Primary loading exceeded secondary offtake.")

    # 5. SKU performance
    if metrics['total_skus'] > 0 and metrics['zero_sec_skus'] > 0:
        pct = (metrics['zero_sec_skus'] / metrics['total_skus']) * 100
        if pct > 50:
            insights.append(f"High SKU inactivity: {metrics['zero_sec_skus']}/{metrics['total_skus']} SKUs ({pct:.0f}%) have zero secondary. Focus activation campaign.")
            score -= 10
        elif pct > 25:
            insights.append(f"Moderate SKU inactivity: {metrics['zero_sec_skus']}/{metrics['total_skus']} SKUs ({pct:.0f}%) show zero secondary. Review product range.")
            score -= 5
        else:
            insights.append(f"Good SKU activation: only {metrics['zero_sec_skus']}/{metrics['total_skus']} SKUs ({pct:.0f}%) have zero secondary.")
            score += 3

    # 6. Value analysis
    if metrics['primary_value'] > 0 and metrics['secondary_value'] > 0:
        val_ratio = metrics['secondary_value'] / metrics['primary_value']
        insights.append(f"Value sell-through: secondary value = ₹{metrics['secondary_value']:,.0f} vs primary value = ₹{metrics['primary_value']:,.0f} ({val_ratio*100:.0f}% realization).")

    score = max(0, min(100, int(score)))
    if score >= 80:   health, label = "healthy",  "Healthy Distributor"
    elif score >= 60: health, label = "caution",  "Needs Attention"
    elif score >= 40: health, label = "warning",  "Performance Warning"
    else:             health, label = "critical", "Critical — Immediate Action"

    return {
        "overall_health": health, "health_label": label, "score": score,
        "dist_name": dist_name,
        "metrics": {k: round(float(v), 2) if isinstance(v, (int, float)) else v for k, v in metrics.items()},
        "recommendations": recs,
        "insights": insights
    }

# ============================
# COLUMNS INFO & HEALTH
# ============================
@api_router.get("/session/{session_id}/columns")
async def get_columns(session_id: str):
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")
    session = sessions[session_id]
    return {
        "col_maps": {ft: {k: v for k, v in m.items() if v}
                     for ft, m in session["col_maps"].items()},
        "files": {ft: {"rows": info["rows"], "columns": info["columns"],
                       "filename": info["filename"]}
                  for ft, info in session["files"].items()},
        "date_range": session.get("date_range"),
        "sku_price_count": len(session.get("sku_prices", {})),
    }

@api_router.get("/health")
async def health_check():
    return {"status": "ok", "active_sessions": len(sessions)}

# NOTE: detail route MUST be registered LAST among distributor routes
# to prevent {dist_name:path} from swallowing /skus, /timeline, /recommendation suffixes
@api_router.get("/session/{session_id}/distributor/{dist_name:path}")
async def get_distributor_detail(session_id: str, dist_name: str):
    return await _get_distributor_detail(session_id, dist_name)

app.include_router(api_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)
