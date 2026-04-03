"""
Backend tests for FMCG Dashboard API
Tests: upload, distributor list, distributor detail, SKUs, timeline, recommendations
"""
import pytest
import requests
import os

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')
PRIMARY_FILE = '/tmp/primary_sales.xlsx'
STOCK_FILE = '/tmp/stock_report.xlsx'

SESSION_ID = None  # shared across tests

class TestHealth:
    """Health check"""
    def test_health(self):
        res = requests.get(f"{BASE_URL}/api/health")
        assert res.status_code == 200
        data = res.json()
        assert data['status'] == 'ok'
        print(f"PASS: Health check OK, active_sessions={data['active_sessions']}")


class TestUpload:
    """Test file upload endpoint"""
    
    def test_upload_no_files(self):
        """Upload with no files should return 400"""
        res = requests.post(f"{BASE_URL}/api/upload")
        assert res.status_code == 400
        print(f"PASS: No files returns 400")

    def test_upload_primary_only(self):
        """Upload primary sales file only"""
        with open(PRIMARY_FILE, 'rb') as f:
            res = requests.post(f"{BASE_URL}/api/upload", files={
                'primary_sales': ('primary_sales.xlsx', f, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
            })
        assert res.status_code == 200
        data = res.json()
        assert 'session_id' in data
        assert 'primary_sales' in data['files_uploaded']
        print(f"PASS: Primary upload OK, session={data['session_id']}, rows detected")

    def test_upload_both_files(self):
        """Upload primary + stock report"""
        global SESSION_ID
        with open(PRIMARY_FILE, 'rb') as f1, open(STOCK_FILE, 'rb') as f2:
            res = requests.post(f"{BASE_URL}/api/upload", files={
                'primary_sales': ('primary_sales.xlsx', f1, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
                'stock_report': ('stock_report.xlsx', f2, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
            })
        assert res.status_code == 200
        data = res.json()
        assert 'session_id' in data
        SESSION_ID = data['session_id']
        assert 'primary_sales' in data['files_uploaded']
        assert 'stock_report' in data['files_uploaded']
        assert data['detected_info']['primary_sales']['rows'] > 0
        assert data['detected_info']['stock_report']['rows'] > 0
        print(f"PASS: Both files uploaded, session={SESSION_ID}")
        print(f"  Primary rows: {data['detected_info']['primary_sales']['rows']}")
        print(f"  Stock rows: {data['detected_info']['stock_report']['rows']}")
        print(f"  Date range: {data.get('date_range')}")
        print(f"  Col map primary: {data['detected_info']['primary_sales']['col_map']}")


class TestDistributors:
    """Test distributor list endpoint"""

    def test_invalid_session(self):
        res = requests.get(f"{BASE_URL}/api/session/invalid-session-id/distributors")
        assert res.status_code == 404
        print("PASS: Invalid session returns 404")

    def test_get_distributors(self):
        """Get distributor list from session"""
        assert SESSION_ID, "Session ID not set - upload test must run first"
        res = requests.get(f"{BASE_URL}/api/session/{SESSION_ID}/distributors")
        assert res.status_code == 200
        data = res.json()
        assert 'distributors' in data
        assert 'summary' in data
        dists = data['distributors']
        assert len(dists) > 0, "Expected at least one distributor"
        summary = data['summary']
        assert 'total_distributors' in summary
        assert summary['total_distributors'] > 0
        # Check first distributor has required fields
        d = dists[0]
        assert 'dist_name' in d
        assert 'primary_qty_mtd' in d
        assert 'stock_status' in d
        print(f"PASS: Got {len(dists)} distributors")
        print(f"  Summary: {summary}")
        print(f"  First dist: {d['dist_name']}, primary={d['primary_qty_mtd']}, status={d['stock_status']}")
        return dists[0]['dist_name']


class TestDistributorDetail:
    """Test distributor detail endpoints"""

    def _get_first_dist(self):
        assert SESSION_ID
        res = requests.get(f"{BASE_URL}/api/session/{SESSION_ID}/distributors")
        assert res.status_code == 200
        dists = res.json()['distributors']
        assert len(dists) > 0
        return dists[0]['dist_name']

    def test_distributor_detail(self):
        dist_name = self._get_first_dist()
        encoded = requests.utils.quote(dist_name)
        res = requests.get(f"{BASE_URL}/api/session/{SESSION_ID}/distributor/{encoded}")
        assert res.status_code == 200
        data = res.json()
        assert data['dist_name'] is not None
        assert 'kpis' in data
        assert 'stock_flow' in data
        print(f"PASS: Distributor detail for '{dist_name}'")
        print(f"  KPIs: {data['kpis']}")
        print(f"  Stock flow: {data['stock_flow']}")

    def test_distributor_skus(self):
        dist_name = self._get_first_dist()
        encoded = requests.utils.quote(dist_name)
        res = requests.get(f"{BASE_URL}/api/session/{SESSION_ID}/distributor/{encoded}/skus")
        assert res.status_code == 200
        data = res.json()
        assert 'skus' in data
        assert 'total_skus' in data
        assert data['total_skus'] >= 0
        print(f"PASS: SKUs for '{dist_name}': {data['total_skus']} SKUs")
        if data['skus']:
            s = data['skus'][0]
            print(f"  First SKU: {s.get('sku_name')}, primary={s.get('primary_qty')}, stock_days={s.get('stock_days')}")

    def test_distributor_timeline(self):
        dist_name = self._get_first_dist()
        encoded = requests.utils.quote(dist_name)
        res = requests.get(f"{BASE_URL}/api/session/{SESSION_ID}/distributor/{encoded}/timeline")
        assert res.status_code == 200
        data = res.json()
        assert 'orders' in data
        assert 'total_orders' in data
        print(f"PASS: Timeline for '{dist_name}': {data['total_orders']} orders")

    def test_distributor_recommendation(self):
        dist_name = self._get_first_dist()
        encoded = requests.utils.quote(dist_name)
        res = requests.get(f"{BASE_URL}/api/session/{SESSION_ID}/distributor/{encoded}/recommendation")
        assert res.status_code == 200
        data = res.json()
        assert 'overall_health' in data
        assert 'score' in data
        assert 'recommendations' in data
        assert 0 <= data['score'] <= 100
        print(f"PASS: Recommendations for '{dist_name}'")
        print(f"  Health: {data['overall_health']}, Score: {data['score']}")
        print(f"  Recommendations: {len(data['recommendations'])}")


if __name__ == '__main__':
    pytest.main([__file__, '-v'])
